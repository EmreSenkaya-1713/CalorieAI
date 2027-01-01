jest.mock('../src/db/pool', () => {
  const inputs = [];
  const sql = { Int: 'int', Date: 'date' };
  return {
    sql, __inputs: inputs,
    getPool: async () => ({
      request() {
        const values = {};
        return {
          input(name, _type, value) { values[name] = value; return this; },
          async query(query) {
            inputs.push({ ...values, query });
            if (query.includes('UserGoals')) return { recordset: [] };
            if (query.includes('ConsumedCalories')) {
              return { recordset: [{ ConsumedCalories: values.date === '2027-01-02' ? 350 : 0, Protein: 20, Carbs: 30, Fat: 12 }] };
            }
            return { recordset: [] };
          },
        };
      },
    }),
  };
});

const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../src/config/env');
const { __inputs } = require('../src/db/pool');
const app = express();
app.use('/dashboard', require('../src/routes/dashboardRoutes'));
const auth = 'Bearer ' + jwt.sign({ sub: 7 }, config.jwtSecret);

beforeEach(() => { __inputs.length = 0; });

test('summary uses the local date supplied by the mobile app', async () => {
  const res = await request(app).get('/dashboard/summary?date=2027-01-02').set('Authorization', auth);
  expect(res.status).toBe(200);
  expect(res.body.consumed.ConsumedCalories).toBe(350);
  expect(__inputs.filter((q) => q.date).every((q) => q.date === '2027-01-02')).toBe(true);
});

test('one-day trends end at the requested local date', async () => {
  const res = await request(app).get('/dashboard/trends?days=1&date=2027-01-02').set('Authorization', auth);
  expect(res.status).toBe(200);
  expect(res.body.days).toBe(1);
  expect(__inputs[0]).toMatchObject({ date: '2027-01-02', days: 0 });
  expect(__inputs[0].query).toContain('BETWEEN DATEADD');
});

test('invalid dates are rejected before querying the database', async () => {
  const res = await request(app).get('/dashboard/summary?date=2027-02-31').set('Authorization', auth);
  expect(res.status).toBe(400);
  expect(__inputs).toHaveLength(0);
});
