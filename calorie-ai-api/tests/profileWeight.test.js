jest.mock('../src/db/pool', () => {
  const state = { queries: [], inputs: [], previous: 70, failLog: false };
  class Transaction {
    async begin() { state.begun = true; }
    async commit() { state.committed = true; }
    async rollback() { state.rolledBack = true; }
  }
  class Request {
    constructor() { this.inputs = {}; }
    input(name, _type, value) { this.inputs[name] = value; return this; }
    async query(query) {
      state.queries.push(query);
      state.inputs.push(this.inputs);
      if (query.includes('UPDATE dbo.Users')) {
        return { recordset: [{ Id: 7, PreviousWeightKg: state.previous, WeightKg: this.inputs.weightKg }] };
      }
      if (state.failLog) throw new Error('Log insert failed');
      return { recordset: [] };
    }
  }
  return {
    __state: state,
    getPool: async () => ({}),
    sql: {
      Transaction, Request, Int: 'int', Bit: 'bit', Date: 'date',
      NVarChar: () => 'nvarchar', Decimal: () => 'decimal',
    },
  };
});

const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../src/config/env');
const { __state: state } = require('../src/db/pool');
const app = express();
app.use(express.json());
app.use('/users', require('../src/routes/userRoutes'));
app.use(require('../src/middleware/errorHandler').errorHandler);
const auth = 'Bearer ' + jwt.sign({ sub: 7 }, config.jwtSecret);

beforeEach(() => {
  Object.assign(state, { queries: [], inputs: [], previous: 70, failLog: false, committed: false, rolledBack: false });
});

test('profile weight changes are logged in the same transaction', async () => {
  const res = await request(app).put('/users/profile').set('Authorization', auth)
    .send({ weightKg: 71.5, weightDate: '2026-12-31' });
  expect(res.status).toBe(200);
  expect(res.body.user.PreviousWeightKg).toBeUndefined();
  expect(state.inputs[1]).toMatchObject({ userId: 7, weight: 71.5, date: '2026-12-31', changed: true });
  expect(state.committed).toBe(true);
});

test('unchanged weight only creates a log if no prior log exists', async () => {
  const res = await request(app).put('/users/profile').set('Authorization', auth).send({ weightKg: 70 });
  expect(res.status).toBe(200);
  expect(state.inputs[1].changed).toBe(false);
  expect(state.queries[1]).toContain('NOT EXISTS');
});

test('rolls back profile update when logging fails', async () => {
  state.failLog = true;
  const res = await request(app).put('/users/profile').set('Authorization', auth).send({ weightKg: 71 });
  expect(res.status).toBe(500);
  expect(state.rolledBack).toBe(true);
  expect(state.committed).toBe(false);
});
