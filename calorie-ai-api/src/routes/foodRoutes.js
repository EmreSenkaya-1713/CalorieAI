const express = require('express');
const { sql, getPool } = require('../db/pool');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/', auth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const pool = await getPool();
    const request = pool.request();
    let query = `
      SELECT TOP 50 Id, NameTr, NameEn, Category, CaloriesPer100g,
             ProteinPer100g, CarbsPer100g, FatPer100g, DefaultPortionG, PortionUnit
      FROM dbo.FoodItems
    `;
    if (q) {
      request.input('q', sql.NVarChar(150), `%${q}%`);
      query += ' WHERE NameTr LIKE @q OR NameEn LIKE @q OR Aliases LIKE @q';
    }
    query += ' ORDER BY NameTr ASC';
    const result = await request.query(query);
    return res.json({ foods: result.recordset });
  } catch (err) {
    return next(err);
  }
});

router.get('/frequent', auth, async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .query(`
        SELECT TOP 12
          mi.FoodItemId,
          mi.FoodName,
          COUNT(*) AS Frequency,
          AVG(mi.PortionGrams) AS AvgPortionGrams,
          AVG(mi.Calories * 100.0 / NULLIF(mi.PortionGrams, 0)) AS CaloriesPer100g,
          AVG(mi.Protein * 100.0 / NULLIF(mi.PortionGrams, 0)) AS ProteinPer100g,
          AVG(mi.Carbs * 100.0 / NULLIF(mi.PortionGrams, 0)) AS CarbsPer100g,
          AVG(mi.Fat * 100.0 / NULLIF(mi.PortionGrams, 0)) AS FatPer100g,
          AVG(mi.Calories) AS AvgCalories
        FROM dbo.MealItems mi
        INNER JOIN dbo.Meals m ON m.Id = mi.MealId
        WHERE m.UserId = @userId
        GROUP BY mi.FoodItemId, mi.FoodName
        ORDER BY Frequency DESC
      `);
    return res.json({ foods: result.recordset });
  } catch (err) {
    return next(err);
  }
});

// GET /api/foods/barcode/:code (OpenFoodFacts free API)
router.get('/barcode/:code', auth, async (req, res, next) => {
  try {
    const code = String(req.params.code || '');
    if (!/^\d{8,14}$/.test(code)) {
      return res.status(400).json({ error: 'Geçersiz barkod numarası.' });
    }
    let resp;
    try {
      resp = await fetch(`https://world.openfoodfacts.org/api/v0/product/${code}.json`, {
        headers: { 'User-Agent': 'CalorieAI-Portfolio/1.0' },
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return res.status(502).json({ error: 'Ürün veri tabanına erişilemedi. Tekrar deneyin.' });
    }
    if (!resp.ok) {
      return res.status(502).json({ error: 'Ürün veri tabanına erişilemedi.' });
    }
    const data = await resp.json();
    if (!data || data.status !== 1 || !data.product) {
      return res.status(404).json({ error: 'Bu barkoda ait ürün bulunamadı.' });
    }
    const p = data.product;
    const n = p.nutriments || {};
    const values = [n['energy-kcal_100g'], n.proteins_100g, n.carbohydrates_100g, n.fat_100g];
    if (values.some((v) => v == null || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0)) {
      return res.status(422).json({ error: 'Bu ürünün 100 g besin değerleri eksik. Öğünü elle ekleyebilirsiniz.' });
    }
    const name = p.product_name_tr || p.product_name || p.brands || `Ürün ${code}`;
    const per100g = {
      calories: Math.round(Number(n['energy-kcal_100g'])),
      protein: Math.round(Number(n.proteins_100g || 0) * 10) / 10,
      carbs: Math.round(Number(n.carbohydrates_100g || 0) * 10) / 10,
      fat: Math.round(Number(n.fat_100g || 0) * 10) / 10,
    };
    return res.json({
      barcode: code,
      food: {
        foodItemId: null,
        foodName: String(name).trim(),
        brand: p.brands || '',
        portionGrams: 100,
        per100g,
        ...per100g,
        confidence: 1,
        source: 'database',
        imageUrl: p.image_small_url || null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
