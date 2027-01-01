const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../src/config/env');
const app = require('../src/app');

const token = jwt.sign({ sub: 7, email: 'test@example.com' }, config.jwtSecret);
const auth = `Bearer ${token}`;

describe('Barcode lookup', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; });

  test('rejects malformed codes before contacting Open Food Facts', async () => {
    global.fetch = jest.fn();
    const res = await request(app).get('/api/foods/barcode/123abc456').set('Authorization', auth);
    expect(res.status).toBe(400);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('returns per-100g nutrition for a product', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 1, product: {
        product_name: 'Test product',
        nutriments: { 'energy-kcal_100g': 200, proteins_100g: 5, carbohydrates_100g: 30, fat_100g: 7 },
      } }),
    });
    const res = await request(app).get('/api/foods/barcode/12345678').set('Authorization', auth);
    expect(res.status).toBe(200);
    expect(res.body.food.per100g).toEqual({ calories: 200, protein: 5, carbs: 30, fat: 7 });
  });

  test('does not turn missing nutrition into zero values', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, json: async () => ({ status: 1, product: { nutriments: {} } }),
    });
    const res = await request(app).get('/api/foods/barcode/12345678').set('Authorization', auth);
    expect(res.status).toBe(422);
  });

  test('reports upstream failures', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('timeout'));
    const res = await request(app).get('/api/foods/barcode/12345678').set('Authorization', auth);
    expect(res.status).toBe(502);
  });
});
