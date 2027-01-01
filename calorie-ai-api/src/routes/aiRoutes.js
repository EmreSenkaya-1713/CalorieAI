const express = require('express');
const { sql, getPool } = require('../db/pool');
const auth = require('../middleware/auth');
const { uploadImage } = require('../middleware/upload');
const { analyzeFoodImage } = require('../services/aiVisionService');
const { calcFromPer100g, matchFoodInList, sumNutrition, round } = require('../services/nutritionService');

const router = express.Router();

router.post('/analyze', auth, uploadImage.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Lütfen bir yemek fotoğrafı yükleyin (image alanı).' });
    }

    const aiResult = await analyzeFoodImage(req.file.path, req.file.mimetype);
    const pool = await getPool();

    // Load nutrition catalog once for consistent matching
    const foodDbResult = await pool.request().query(`
      SELECT Id, NameTr, NameEn, Aliases, CaloriesPer100g, ProteinPer100g,
             CarbsPer100g, FatPer100g, DefaultPortionG, PortionUnit
      FROM dbo.FoodItems
    `);
    const foodRows = foodDbResult.recordset;

    const imageInsert = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('fileName', sql.NVarChar(255), req.file.filename)
      .input('originalName', sql.NVarChar(255), req.file.originalname || req.file.filename)
      .input('mimeType', sql.NVarChar(80), req.file.mimetype)
      .input('size', sql.Int, req.file.size)
      .input('storagePath', sql.NVarChar(500), `/uploads/${req.file.filename}`)
      .input('provider', sql.NVarChar(40), aiResult.provider)
      .input('raw', sql.NVarChar(sql.MAX), aiResult.rawText)
      .query(`
        INSERT INTO dbo.FoodImages
          (UserId, FileName, OriginalName, MimeType, FileSizeBytes, StoragePath, AiProvider, AiRawResponse)
        OUTPUT INSERTED.Id, INSERTED.StoragePath
        VALUES (@userId, @fileName, @originalName, @mimeType, @size, @storagePath, @provider, @raw)
      `);

    const items = aiResult.items.map((detected) => {
      const matched =
        matchFoodInList(detected.nameTr, foodRows) ||
        matchFoodInList(detected.nameEn, foodRows);

      if (matched) {
        const macros = calcFromPer100g(matched, detected.portionGrams);
        return {
          foodItemId: matched.Id,
          foodName: matched.NameTr,
          portionGrams: detected.portionGrams,
          per100g: {
            calories: Number(matched.CaloriesPer100g),
            protein: Number(matched.ProteinPer100g),
            carbs: Number(matched.CarbsPer100g),
            fat: Number(matched.FatPer100g),
          },
          ...macros,
          confidence: detected.confidence,
          source: 'database',
        };
      }

      const factor = detected.portionGrams / 100;
      return {
        foodItemId: null,
        foodName: detected.nameTr,
        portionGrams: detected.portionGrams,
        per100g: detected.fallbackPer100g,
        calories: Math.round(detected.fallbackPer100g.calories * factor),
        protein: round(detected.fallbackPer100g.protein * factor),
        carbs: round(detected.fallbackPer100g.carbs * factor),
        fat: round(detected.fallbackPer100g.fat * factor),
        confidence: detected.confidence,
        source: 'ai_estimate',
      };
    });

    return res.json({
      foodImageId: imageInsert.recordset[0].Id,
      imageUrl: imageInsert.recordset[0].StoragePath,
      provider: aiResult.provider,
      items,
      totals: sumNutrition(items),
      disclaimer: 'Değerler tahmindir; kesin laboratuvar ölçümü değildir.',
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
