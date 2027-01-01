import AsyncStorage from '@react-native-async-storage/async-storage';

export function localDate(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const waterKey = (userId) => `calorieai_water_goal_${userId}`;

export async function getWaterGoal(userId) {
  const value = Number(await AsyncStorage.getItem(waterKey(userId)));
  return value >= 250 && value <= 10000 ? value : 2500;
}

export async function saveWaterGoal(userId, ml) {
  if (!Number.isInteger(ml) || ml < 250 || ml > 10000) throw new Error('Su hedefi 250–10000 ml arasında olmalı.');
  await AsyncStorage.setItem(waterKey(userId), String(ml));
}
