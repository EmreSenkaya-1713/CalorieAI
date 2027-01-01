const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { sql, getPool } = require('../db/pool');
const config = require('../config/env');
const auth = require('../middleware/auth');

const router = express.Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email().max(150),
  password: z.string().min(6).max(100),
  dailyCalories: z.number().int().min(1000).max(6000).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function signToken(user) {
  return jwt.sign({ sub: user.Id, email: user.Email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const pool = await getPool();

    const existing = await pool
      .request()
      .input('email', sql.NVarChar(150), data.email.toLowerCase())
      .query('SELECT Id FROM dbo.Users WHERE Email = @email');

    if (existing.recordset.length > 0) {
      return res.status(409).json({ error: 'Bu e-posta adresi zaten kayıtlı.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const insertUser = await pool
      .request()
      .input('fullName', sql.NVarChar(100), data.fullName.trim())
      .input('email', sql.NVarChar(150), data.email.toLowerCase())
      .input('passwordHash', sql.NVarChar(255), passwordHash)
      .query(`
        INSERT INTO dbo.Users (FullName, Email, PasswordHash)
        OUTPUT INSERTED.Id, INSERTED.FullName, INSERTED.Email, INSERTED.IsPrivate, INSERTED.CreatedAt
        VALUES (@fullName, @email, @passwordHash)
      `);

    const user = insertUser.recordset[0];
    const dailyCalories = data.dailyCalories || 2000;

    await pool
      .request()
      .input('userId', sql.Int, user.Id)
      .input('dailyCalories', sql.Int, dailyCalories)
      .input('protein', sql.Decimal(6, 2), Math.round((dailyCalories * 0.25) / 4))
      .input('carbs', sql.Decimal(6, 2), Math.round((dailyCalories * 0.45) / 4))
      .input('fat', sql.Decimal(6, 2), Math.round((dailyCalories * 0.3) / 9))
      .query(`
        INSERT INTO dbo.UserGoals (UserId, DailyCalories, ProteinGrams, CarbsGrams, FatGrams, GoalType)
        VALUES (@userId, @dailyCalories, @protein, @carbs, @fat, 'maintain')
      `);

    return res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const pool = await getPool();

    const result = await pool
      .request()
      .input('email', sql.NVarChar(150), data.email.toLowerCase())
      .query(`
        SELECT Id, FullName, Email, PasswordHash, Age, Gender, HeightCm, WeightKg, ActivityLevel, IsPrivate
        FROM dbo.Users WHERE Email = @email
      `);

    const user = result.recordset[0];
    if (!user || !(await bcrypt.compare(data.password, user.PasswordHash))) {
      return res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
    }

    const { PasswordHash: _hidden, ...safeUser } = user;
    return res.json({ token: signToken(user), user: safeUser });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', auth, async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, req.user.id)
      .query(`
        SELECT Id, FullName, Email, Age, Gender, HeightCm, WeightKg, ActivityLevel, IsPrivate, CreatedAt
        FROM dbo.Users WHERE Id = @id
      `);
    if (!result.recordset[0]) {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    }
    return res.json({ user: result.recordset[0] });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
