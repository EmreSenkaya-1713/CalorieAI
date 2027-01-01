const fs = require('fs');
const config = require('../config/env');

const VISION_PROMPT = `You are an expert Turkish & international food nutritionist analyzing a real meal photo.
Carefully inspect ONLY what is clearly visible in the photo.
Rules:
1. List ONLY food items you are genuinely confident are visible. Do NOT invent, guess, or pad the list.
2. If you see a dish you recognize accurately (for example wrapped meat vs chicken, soup vs yogurt vs cacık with cucumber, clay casserole vs pasta), name it precisely in Turkish and English.
3. Combine duplicate bowls of the same dish into one entry with combined grams, or list clearly distinct dishes once.
4. Set realistic confidence (0.0 to 1.0). Omit anything below 0.6.
5. Output ONLY compact minified JSON with this schema (replace placeholders, never output placeholder text):
{"items":[{"nameTr":"<turkish_name>","nameEn":"<english_name>","portionGrams":150,"confidence":0.85,"fallbackPer100g":{"calories":200,"protein":10,"carbs":20,"fat":8}}]}`;

function parseJsonResponse(rawText) {
  let cleaned = String(rawText || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }

  const parsed = JSON.parse(cleaned);
  if (!parsed || !Array.isArray(parsed.items)) {
    throw new Error('AI yanıtı beklenen JSON formatında değil.');
  }

  const seen = new Set();
  const normalized = [];
  for (const item of parsed.items) {
    const nameTr = String(item.nameTr || item.nameEn || '').trim();
    const nameEn = String(item.nameEn || item.nameTr || '').trim();
    const confidence = Math.max(0, Math.min(1, Number(item.confidence) || 0.7));
    if (!nameTr || nameTr.includes('<') || confidence < 0.55) continue;

    const key = nameTr.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    normalized.push({
      nameTr,
      nameEn,
      portionGrams: Math.max(10, Math.min(2000, Number(item.portionGrams) || 100)),
      confidence,
      fallbackPer100g: {
        calories: Number(item.fallbackPer100g?.calories) || 150,
        protein: Number(item.fallbackPer100g?.protein) || 6,
        carbs: Number(item.fallbackPer100g?.carbs) || 18,
        fat: Number(item.fallbackPer100g?.fat) || 6,
      },
    });
  }
  return normalized;
}

function makeHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function analyzeWithGemini(filePath, mimeType) {
  const base64 = fs.readFileSync(filePath).toString('base64');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.ai.geminiModel}:generateContent?key=${config.ai.geminiApiKey}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: VISION_PROMPT },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0, maxOutputTokens: 550 },
    }),
  });

  if (res.status === 429) {
    throw makeHttpError(429, 'AI servisi yoğun. Lütfen 15-20 saniye bekleyip tekrar deneyin.');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API hatası (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return { provider: 'gemini', rawText: text, items: parseJsonResponse(text) };
}

async function analyzeWithOpenAI(filePath, mimeType) {
  const base64 = fs.readFileSync(filePath).toString('base64');
  const res = await fetch(`${config.ai.openaiBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.ai.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: config.ai.openaiModel,
      temperature: 0,
      max_tokens: 550,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: VISION_PROMPT },
            {
              type: 'image_url',
              image_url: { url: `data:${mimeType};base64,${base64}` },
            },
          ],
        },
      ],
    }),
  });

  if (res.status === 429) {
    throw makeHttpError(429, 'AI hız limitine ulaşıldı. Lütfen 20 saniye bekleyip tekrar deneyin.');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API hatası (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  try {
    return { provider: 'openai', rawText: text, items: parseJsonResponse(text) };
  } catch {
    throw makeHttpError(502, 'AI yanıtı okunamadı. Daha net bir açıyla tekrar deneyin.');
  }
}

async function analyzeMock() {
  const mockItems = [
    {
      nameTr: 'Izgara Tavuk Göğsü',
      nameEn: 'Grilled Chicken Breast',
      portionGrams: 160,
      confidence: 0.94,
      fallbackPer100g: { calories: 165, protein: 31, carbs: 0, fat: 3.6 },
    },
    {
      nameTr: 'Pirinç Pilavı',
      nameEn: 'White Rice',
      portionGrams: 150,
      confidence: 0.89,
      fallbackPer100g: { calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
    },
    {
      nameTr: 'Çoban Salata',
      nameEn: 'Shepherd Salad',
      portionGrams: 130,
      confidence: 0.86,
      fallbackPer100g: { calories: 45, protein: 1.2, carbs: 6, fat: 2 },
    },
  ];
  return {
    provider: 'mock',
    rawText: JSON.stringify({ items: mockItems }),
    items: mockItems,
  };
}

async function analyzeFoodImage(filePath, mimeType) {
  if (config.ai.provider === 'gemini' && config.ai.geminiApiKey) {
    return analyzeWithGemini(filePath, mimeType);
  }
  if (config.ai.provider === 'openai' && config.ai.openaiApiKey) {
    return analyzeWithOpenAI(filePath, mimeType);
  }
  return analyzeMock();
}

module.exports = { analyzeFoodImage, parseJsonResponse };
