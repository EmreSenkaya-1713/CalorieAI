const express = require('express');
const { z } = require('zod');
const { sql, getPool } = require('../db/pool');
const auth = require('../middleware/auth');

const router = express.Router();

const profileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  age: z.number().int().min(10).max(120).nullable().optional(),
  gender: z.enum(['male', 'female', 'other']).nullable().optional(),
  heightCm: z.number().min(80).max(250).nullable().optional(),
  weightKg: z.number().min(25).max(350).nullable().optional(),
  weightDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']).optional(),
  isPrivate: z.boolean().optional(),
});

const goalSchema = z.object({
  dailyCalories: z.number().int().min(1000).max(6000),
  proteinGrams: z.number().min(20).max(500),
  carbsGrams: z.number().min(20).max(900),
  fatGrams: z.number().min(15).max(300),
  goalType: z.enum(['lose', 'maintain', 'gain']).default('maintain'),
});

router.put('/profile', auth, async (req, res, next) => {
  try {
    const data = profileSchema.parse(req.body);
    const pool = await getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const result = await new sql.Request(tx)
        .input('id', sql.Int, req.user.id)
        .input('fullName', sql.NVarChar(100), data.fullName ?? null)
        .input('age', sql.Int, data.age ?? null)
        .input('gender', sql.NVarChar(20), data.gender ?? null)
        .input('heightCm', sql.Decimal(5, 2), data.heightCm ?? null)
        .input('weightKg', sql.Decimal(5, 2), data.weightKg ?? null)
        .input('activityLevel', sql.NVarChar(30), data.activityLevel ?? null)
        .input('isPrivate', sql.Bit, data.isPrivate ?? null)
        .query(`
          UPDATE dbo.Users
          SET FullName = COALESCE(@fullName, FullName),
              Age = COALESCE(@age, Age),
              Gender = COALESCE(@gender, Gender),
              HeightCm = COALESCE(@heightCm, HeightCm),
              WeightKg = COALESCE(@weightKg, WeightKg),
              ActivityLevel = COALESCE(@activityLevel, ActivityLevel),
              IsPrivate = COALESCE(@isPrivate, IsPrivate),
              UpdatedAt = SYSUTCDATETIME()
          OUTPUT DELETED.WeightKg AS PreviousWeightKg, INSERTED.Id, INSERTED.FullName, INSERTED.Email, INSERTED.Age,
                 INSERTED.Gender, INSERTED.HeightCm, INSERTED.WeightKg,
                 INSERTED.ActivityLevel, INSERTED.IsPrivate
          WHERE Id = @id
        `);
      const row = result.recordset[0];
      if (row && data.weightKg != null) {
        await new sql.Request(tx)
          .input('userId', sql.Int, req.user.id)
          .input('weight', sql.Decimal(5, 2), row.WeightKg)
          .input('date', sql.Date, data.weightDate || new Date().toISOString().slice(0, 10))
          .input('changed', sql.Bit, Number(row.PreviousWeightKg) !== Number(row.WeightKg))
          .query(`
            INSERT INTO dbo.WeightLogs (UserId, LogDate, WeightKg)
            SELECT @userId, @date, @weight
            WHERE @changed = 1 OR NOT EXISTS (SELECT 1 FROM dbo.WeightLogs WHERE UserId = @userId)
          `);
      }
      await tx.commit();
      if (!row) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      const { PreviousWeightKg, ...user } = row;
      return res.json({ user });
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  } catch (err) {
    return next(err);
  }
});

router.get('/goals', auth, async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .query(`
        SELECT TOP 1 Id, DailyCalories, ProteinGrams, CarbsGrams, FatGrams, GoalType, EffectiveFrom
        FROM dbo.UserGoals
        WHERE UserId = @userId AND IsActive = 1
        ORDER BY CreatedAt DESC
      `);
    return res.json({
      goal: result.recordset[0] || {
        DailyCalories: 2000,
        ProteinGrams: 120,
        CarbsGrams: 220,
        FatGrams: 65,
        GoalType: 'maintain',
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/goals', auth, async (req, res, next) => {
  try {
    const data = goalSchema.parse(req.body);
    const pool = await getPool();
    await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .query('UPDATE dbo.UserGoals SET IsActive = 0 WHERE UserId = @userId AND IsActive = 1');

    const inserted = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('dailyCalories', sql.Int, data.dailyCalories)
      .input('protein', sql.Decimal(6, 2), data.proteinGrams)
      .input('carbs', sql.Decimal(6, 2), data.carbsGrams)
      .input('fat', sql.Decimal(6, 2), data.fatGrams)
      .input('goalType', sql.NVarChar(30), data.goalType)
      .query(`
        INSERT INTO dbo.UserGoals (UserId, DailyCalories, ProteinGrams, CarbsGrams, FatGrams, GoalType, IsActive)
        OUTPUT INSERTED.Id, INSERTED.DailyCalories, INSERTED.ProteinGrams,
               INSERTED.CarbsGrams, INSERTED.FatGrams, INSERTED.GoalType, INSERTED.EffectiveFrom
        VALUES (@userId, @dailyCalories, @protein, @carbs, @fat, @goalType, 1)
      `);

    return res.json({ goal: inserted.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
