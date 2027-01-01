const express = require('express');
const { sql, getPool } = require('../db/pool');
const auth = require('../middleware/auth');

const router = express.Router();

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

router.get('/summary', auth, async (req, res, next) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    if (!validDate(date)) return res.status(400).json({ error: 'Geçersiz tarih.' });
    const pool = await getPool();

    const goalRes = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .query(`
        SELECT TOP 1 DailyCalories, ProteinGrams, CarbsGrams, FatGrams, GoalType
        FROM dbo.UserGoals
        WHERE UserId = @userId AND IsActive = 1
        ORDER BY CreatedAt DESC
      `);

    const goal = goalRes.recordset[0] || {
      DailyCalories: 2000,
      ProteinGrams: 120,
      CarbsGrams: 220,
      FatGrams: 65,
      GoalType: 'maintain',
    };

    const dailyRes = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .query(`
        SELECT
          ISNULL(SUM(TotalCalories), 0) AS ConsumedCalories,
          ISNULL(SUM(TotalProtein), 0) AS Protein,
          ISNULL(SUM(TotalCarbs), 0) AS Carbs,
          ISNULL(SUM(TotalFat), 0) AS Fat
        FROM dbo.Meals
        WHERE UserId = @userId AND MealDate = @date
      `);

    const byTypeRes = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('date', sql.Date, date)
      .query(`
        SELECT MealType, SUM(TotalCalories) AS Calories, COUNT(*) AS MealCount
        FROM dbo.Meals
        WHERE UserId = @userId AND MealDate = @date
        GROUP BY MealType
      `);

    const consumed = dailyRes.recordset[0];
    return res.json({
      date,
      goal,
      consumed,
      remainingCalories: Math.max(0, Math.round(goal.DailyCalories - consumed.ConsumedCalories)),
      byMealType: byTypeRes.recordset,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/trends', auth, async (req, res, next) => {
  try {
    const days = Math.min(30, Math.max(1, Math.floor(Number(req.query.days) || 7)));
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    if (!validDate(date)) return res.status(400).json({ error: 'Geçersiz tarih.' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('userId', sql.Int, req.user.id)
      .input('days', sql.Int, days - 1)
      .input('date', sql.Date, date)
      .query(`
        SELECT MealDate AS Date,
               SUM(TotalCalories) AS Calories,
               SUM(TotalProtein) AS Protein,
               SUM(TotalCarbs) AS Carbs,
               SUM(TotalFat) AS Fat
        FROM dbo.Meals
        WHERE UserId = @userId
          AND MealDate BETWEEN DATEADD(DAY, -@days, @date) AND @date
        GROUP BY MealDate
        ORDER BY MealDate ASC
      `);
    return res.json({ days, points: result.recordset });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
