const round = (n) => Math.round((Number(n) || 0) * 10) / 10;

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

function calcFromPer100g(food, portionGrams) {
  const factor = Number(portionGrams) / 100;
  return {
    calories: Math.round(Number(food.CaloriesPer100g) * factor),
    protein: round(Number(food.ProteinPer100g) * factor),
    carbs: round(Number(food.CarbsPer100g) * factor),
    fat: round(Number(food.FatPer100g) * factor),
  };
}

function sumNutrition(items) {
  return items.reduce(
    (acc, item) => ({
      totalCalories: Math.round(acc.totalCalories + (Number(item.calories) || 0)),
      totalProtein: round(acc.totalProtein + (Number(item.protein) || 0)),
      totalCarbs: round(acc.totalCarbs + (Number(item.carbs) || 0)),
      totalFat: round(acc.totalFat + (Number(item.fat) || 0)),
    }),
    { totalCalories: 0, totalProtein: 0, totalCarbs: 0, totalFat: 0 }
  );
}

/**
 * Matches AI-detected food names against FoodItems DB rows using strict scoring.
 * Never overrides a specific meat/chicken dish with a wrong generic alias.
 */
function matchFoodInList(detectedName, foodRows) {
  const q = normalizeText(detectedName);
  if (!q) return null;

  // 1. Exact Turkish or English name match
  const exact = foodRows.find(
    (f) => normalizeText(f.NameTr) === q || normalizeText(f.NameEn) === q
  );
  if (exact) return exact;

  // 2. Exact alias match
  const exactAlias = foodRows.find((f) =>
    (f.Aliases || '')
      .split(',')
      .some((a) => normalizeText(a) === q)
  );
  if (exactAlias) return exactAlias;

  // 3. Conservative substring match: prefer the longest matching food name/alias
  let best = null;
  let bestScore = 0;

  for (const f of foodRows) {
    const candidates = [
      normalizeText(f.NameTr),
      normalizeText(f.NameEn),
      ...(f.Aliases || '').split(',').map(normalizeText),
    ].filter((c) => c.length >= 4);

    for (const c of candidates) {
      if (q.includes(c) || c.includes(q)) {
        const overlap = Math.min(q.length, c.length);
        const ratio = overlap / Math.max(q.length, c.length);
        // Require at least 60% similarity to avoid mapping e.g. "Tavuk Burger" -> "Tavuk"
        if (ratio >= 0.6 && overlap > bestScore) {
          bestScore = overlap;
          best = f;
        }
      }
    }
  }

  return best;
}

module.exports = { round, calcFromPer100g, sumNutrition, matchFoodInList };
