const express = require('express');
const { z } = require('zod');
const { sql, getPool } = require('../db/pool');
const auth = require('../middleware/auth');
const { sumNutrition } = require('../services/nutritionService');

const router = express.Router();

const mealItemSchema = z.object({
  foodItemId: z.number().int().nullable().optional(),
  foodName: z.string().min(1).max(150),
  portionGrams: z.number().positive().max(3000),
  calories: z.number().min(0).max(5000),
  protein: z.number().min(0).max(500),
  carbs: z.number().min(0).max(1000),
  fat: z.number().min(0).max(500),
  confidence: z.number().min(0).max(1).nullable().optional(),
  source: z.enum(['database', 'ai_estimate', 'manual']).default('database'),
});

const createMealSchema = z.object({
  foodImageId: z.number().int().nullable().optional(),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
  mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).nullable().optional(),
  items: z.array(mealItemSchema).min(1),
});

router.get('/', auth, async (req, res, next) => {
  try {
    const date = req.query.date || null;
    const pool = await getPool();
    const request = pool.request().input('userId', sql.Int, req.user.id);

    let mealQuery = `
      SELECT m.Id, m.MealType, m.MealDate, m.Notes, m.TotalCalories,
             m.TotalProtein, m.TotalCarbs, m.TotalFat, m.CreatedAt,
             fi.StoragePath AS ImageUrl
      FROM dbo.Meals m
      LEFT JOIN dbo.FoodImages fi ON fi.Id = m.FoodImageId
      WHERE m.UserId = @userId
    `;
    if (date) {
      request.input('date', sql.Date, date);
      mealQuery += ' AND m.MealDate = @date';
    }
    mealQuery += ' ORDER BY m.MealDate DESC, m.CreatedAt DESC';

    const mealsResult = await request.query(mealQuery);
    const meals = mealsResult.recordset;

    if (meals.length === 0) {
      return res.json({ meals: [] });
    }

    const mealIds = meals.map((m) => m.Id);
    const itemsResult = await pool.request().query(`
      SELECT Id, MealId, FoodItemId, FoodName, PortionGrams, Calories, Protein, Carbs, Fat, Confidence, Source
      FROM dbo.MealItems
      WHERE MealId IN (${mealIds.join(',')})
    `);

    const itemsByMeal = itemsResult.recordset.reduce((acc, item) => {
      acc[item.MealId] = acc[item.MealId] || [];
      acc[item.MealId].push(item);
      return acc;
    }, {});

    return res.json({
      meals: meals.map((m) => ({ ...m, items: itemsByMeal[m.Id] || [] })),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', auth, async (req, res, next) => {
  try {
    const data = createMealSchema.parse(req.body);
    const totals = sumNutrition(data.items);
    const pool = await getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();

    try {
      const mealInsert = await new sql.Request(tx)
        .input('userId', sql.Int, req.user.id)
        .input('foodImageId', sql.Int, data.foodImageId ?? null)
        .input('mealType', sql.NVarChar(30), data.mealType)
        .input('mealDate', sql.Date, data.mealDate || new Date().toISOString().slice(0, 10))
        .input('notes', sql.NVarChar(500), data.notes ?? null)
        .input('totalCal', sql.Decimal(8, 2), totals.totalCalories)
        .input('totalProt', sql.Decimal(7, 2), totals.totalProtein)
        .input('totalCarb', sql.Decimal(7, 2), totals.totalCarbs)
        .input('totalFat', sql.Decimal(7, 2), totals.totalFat)
        .query(`
          INSERT INTO dbo.Meals
            (UserId, FoodImageId, MealType, MealDate, Notes, TotalCalories, TotalProtein, TotalCarbs, TotalFat)
          OUTPUT INSERTED.*
          VALUES (@userId, @foodImageId, @mealType, @mealDate, @notes, @totalCal, @totalProt, @totalCarb, @totalFat)
        `);

      const meal = mealInsert.recordset[0];
      for (const item of data.items) {
        await new sql.Request(tx)
          .input('mealId', sql.Int, meal.Id)
          .input('foodItemId', sql.Int, item.foodItemId ?? null)
          .input('foodName', sql.NVarChar(150), item.foodName)
          .input('portionGrams', sql.Decimal(7, 2), item.portionGrams)
          .input('calories', sql.Decimal(8, 2), item.calories)
          .input('protein', sql.Decimal(7, 2), item.protein)
          .input('carbs', sql.Decimal(7, 2), item.carbs)
          .input('fat', sql.Decimal(7, 2), item.fat)
          .input('confidence', sql.Decimal(4, 3), item.confidence ?? null)
          .input('source', sql.NVarChar(20), item.source)
          .query(`
            INSERT INTO dbo.MealItems
              (MealId, FoodItemId, FoodName, PortionGrams, Calories, Protein, Carbs, Fat, Confidence, Source)
            VALUES
              (@mealId, @foodItemId, @foodName, @portionGrams, @calories, @protein, @carbs, @fat, @confidence, @source)
          `);
      }

      await tx.commit();
      return res.status(201).json({ meal: { ...meal, items: data.items } });
    } catch (innerErr) {
      await tx.rollback();
      throw innerErr;
    }
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', auth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Geçersiz öğün ID.' });
    }
    const data = createMealSchema.parse(req.body);
    const totals = sumNutrition(data.items);
    const pool = await getPool();

    const ownerCheck = await pool
      .request()
      .input('id', sql.Int, id)
      .input('userId', sql.Int, req.user.id)
      .query('SELECT Id FROM dbo.Meals WHERE Id = @id AND UserId = @userId');

    if (ownerCheck.recordset.length === 0) {
      return res.status(404).json({ error: 'Öğün bulunamadı.' });
    }

    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const updated = await new sql.Request(tx)
        .input('id', sql.Int, id)
        .input('userId', sql.Int, req.user.id)
        .input('mealType', sql.NVarChar(30), data.mealType)
        .input('mealDate', sql.Date, data.mealDate || new Date().toISOString().slice(0, 10))
        .input('notes', sql.NVarChar(500), data.notes ?? null)
        .input('totalCal', sql.Decimal(8, 2), totals.totalCalories)
        .input('totalProt', sql.Decimal(7, 2), totals.totalProtein)
        .input('totalCarb', sql.Decimal(7, 2), totals.totalCarbs)
        .input('totalFat', sql.Decimal(7, 2), totals.totalFat)
        .query(`
          UPDATE dbo.Meals
          SET MealType = @mealType,
              MealDate = @mealDate,
              Notes = @notes,
              TotalCalories = @totalCal,
              TotalProtein = @totalProt,
              TotalCarbs = @totalCarb,
              TotalFat = @totalFat,
              UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.*
          WHERE Id = @id AND UserId = @userId
        `);

      await new sql.Request(tx)
        .input('mealId', sql.Int, id)
        .query('DELETE FROM dbo.MealItems WHERE MealId = @mealId');

      for (const item of data.items) {
        await new sql.Request(tx)
          .input('mealId', sql.Int, id)
          .input('foodItemId', sql.Int, item.foodItemId ?? null)
          .input('foodName', sql.NVarChar(150), item.foodName)
          .input('portionGrams', sql.Decimal(7, 2), item.portionGrams)
          .input('calories', sql.Decimal(8, 2), item.calories)
          .input('protein', sql.Decimal(7, 2), item.protein)
          .input('carbs', sql.Decimal(7, 2), item.carbs)
          .input('fat', sql.Decimal(7, 2), item.fat)
          .input('confidence', sql.Decimal(4, 3), item.confidence ?? null)
          .input('source', sql.NVarChar(20), item.source)
          .query(`
            INSERT INTO dbo.MealItems
              (MealId, FoodItemId, FoodName, PortionGrams, Calories, Protein, Carbs, Fat, Confidence, Source)
            VALUES
              (@mealId, @foodItemId, @foodName, @portionGrams, @calories, @protein, @carbs, @fat, @confidence, @source)
          `);
      }

      await tx.commit();
      return res.json({ meal: { ...updated.recordset[0], items: data.items } });
    } catch (innerErr) {
      await tx.rollback();
      throw innerErr;
    }
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', auth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Geçersiz öğün ID.' });
    }
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('userId', sql.Int, req.user.id)
      .query('DELETE FROM dbo.Meals WHERE Id = @id AND UserId = @userId');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Öğün bulunamadı.' });
    }
    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
