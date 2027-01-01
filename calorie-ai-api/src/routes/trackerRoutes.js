const express = require('express');
const { z } = require('zod');
const { sql, getPool } = require('../db/pool');
const auth = require('../middleware/auth');

const router = express.Router();

const waterSchema = z.object({
  amountMl: z.number().int().min(50).max(3000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const weightSchema = z.object({
  weightKg: z.number().min(25).max(350),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

// GET /api/water?date=YYYY-MM-DD
router.get('/water', auth, async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const pool = await getPool();
    const result = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .query(`
        SELECT ISNULL(SUM(AmountMl), 0) AS TotalMl, COUNT(*) AS Count
        FROM dbo.WaterLogs
        WHERE UserId = @userId AND LogDate = @date
      `);
    return res.json({
      date,
      totalMl: Number(result.recordset[0]?.TotalMl || 0),
      goalMl: 2500,
      count: Number(result.recordset[0]?.Count || 0),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/water
router.post('/water', auth, async (req, res, next) => {
  try {
    const data = waterSchema.parse(req.body);
    const date = data.date || new Date().toISOString().slice(0, 10);
    const pool = await getPool();
    await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .input('amount', sql.Int, data.amountMl)
      .query('INSERT INTO dbo.WaterLogs (UserId, LogDate, AmountMl) VALUES (@userId, @date, @amount)');

    const sumRes = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .query('SELECT ISNULL(SUM(AmountMl), 0) AS TotalMl FROM dbo.WaterLogs WHERE UserId = @userId AND LogDate = @date');

    return res.status(201).json({
      date,
      totalMl: Number(sumRes.recordset[0]?.TotalMl || 0),
      goalMl: 2500,
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/water/last?date=YYYY-MM-DD
router.delete('/water/last', auth, async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const pool = await getPool();
    await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .query(`
        DELETE FROM dbo.WaterLogs
        WHERE Id = (
          SELECT TOP 1 Id FROM dbo.WaterLogs
          WHERE UserId = @userId AND LogDate = @date
          ORDER BY CreatedAt DESC, Id DESC
        )
      `);

    const sumRes = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .query('SELECT ISNULL(SUM(AmountMl), 0) AS TotalMl FROM dbo.WaterLogs WHERE UserId = @userId AND LogDate = @date');

    return res.json({
      date,
      totalMl: Number(sumRes.recordset[0]?.TotalMl || 0),
      goalMl: 2500,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/weight?days=60
router.get('/weight', auth, async (req, res, next) => {
  try {
    const days = Math.min(365, Math.max(7, Number(req.query.days) || 60));
    const pool = await getPool();
    const result = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('days', sql.Int, days)
      .query(`
        SELECT LogDate AS Date, WeightKg
        FROM (
          SELECT LogDate, WeightKg,
                 ROW_NUMBER() OVER (PARTITION BY LogDate ORDER BY CreatedAt DESC, Id DESC) AS rn
          FROM dbo.WeightLogs
          WHERE UserId = @userId
            AND LogDate >= DATEADD(DAY, -@days, CAST(SYSUTCDATETIME() AS DATE))
        ) t
        WHERE rn = 1
        ORDER BY LogDate ASC
      `);
    return res.json({ points: result.recordset });
  } catch (err) {
    return next(err);
  }
});

// POST /api/weight
router.post('/weight', auth, async (req, res, next) => {
  try {
    const data = weightSchema.parse(req.body);
    const date = data.date || new Date().toISOString().slice(0, 10);
    const pool = await getPool();
    await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .input('weight', sql.Decimal(5, 2), data.weightKg)
      .query('INSERT INTO dbo.WeightLogs (UserId, LogDate, WeightKg) VALUES (@userId, @date, @weight)');

    await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('weight', sql.Decimal(5, 2), data.weightKg)
      .query('UPDATE dbo.Users SET WeightKg = @weight, UpdatedAt = SYSUTCDATETIME() WHERE Id = @userId');

    return res.status(201).json({ date, weightKg: data.weightKg });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
