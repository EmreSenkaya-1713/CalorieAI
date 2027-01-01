const request = require('supertest');
const app = require('../src/app');
const { calcFromPer100g, matchFoodInList, sumNutrition } = require('../src/services/nutritionService');
const { parseJsonResponse } = require('../src/services/aiVisionService');

describe('CalorieAI API smoke tests', () => {
  test('GET /api/health returns ok status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('calorie-ai-api');
  });

  test('Protected routes reject unauthenticated requests', async () => {
    const mealsRes = await request(app).get('/api/meals');
    expect(mealsRes.status).toBe(401);

    const dashRes = await request(app).get('/api/dashboard/summary');
    expect(dashRes.status).toBe(401);
  });

  test('Unknown route returns 404 JSON', async () => {
    const res = await request(app).get('/api/nonexistent');
    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });
});

describe('Nutrition & AI parsing services', () => {
  const sampleFoods = [
    {
      Id: 1,
      NameTr: 'Izgara Tavuk Göğsü',
      NameEn: 'Grilled Chicken Breast',
      Aliases: 'tavuk,chicken',
      CaloriesPer100g: 165,
      ProteinPer100g: 31,
      CarbsPer100g: 0,
      FatPer100g: 3.6,
    },
  ];

  test('matches food item by Turkish/alias name and calculates macros', () => {
    const match = matchFoodInList('tavuk', sampleFoods);
    expect(match).not.toBeNull();
    expect(match.Id).toBe(1);

    const macros = calcFromPer100g(match, 200);
    expect(macros.calories).toBe(330);
    expect(macros.protein).toBe(62);
    expect(macros.fat).toBe(7.2);
  });

  test('sums multiple items accurately', () => {
    const totals = sumNutrition([
      { calories: 264, protein: 49.6, carbs: 0, fat: 5.8 },
      { calories: 195, protein: 4.1, carbs: 42, fat: 0.5 },
    ]);
    expect(totals.totalCalories).toBe(459);
    expect(totals.totalCarbs).toBe(42);
  });

  test('parses fenced JSON response from AI provider', () => {
    const items = parseJsonResponse(
      '```json\n{"items":[{"nameTr":"Pirinç Pilavı","nameEn":"White Rice","portionGrams":150,"confidence":0.9}]}\n```'
    );
    expect(items).toHaveLength(1);
    expect(items[0].portionGrams).toBe(150);
  });
});
