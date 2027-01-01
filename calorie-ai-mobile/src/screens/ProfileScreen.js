import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, TouchableOpacity, Switch, StyleSheet, Platform } from 'react-native';
import { Alert } from '../services/alerts';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import { WeightChart } from '../components/MacroCharts';
import { getWaterGoal, saveWaterGoal, localDate } from '../services/trackerPreferences';
import { getRemindersEnabled, setRemindersEnabled } from '../services/notifications';

const GENDERS = [
  { key: 'male', label: 'Erkek' },
  { key: 'female', label: 'Kadın' },
  { key: 'other', label: 'Diğer' },
];

const ACTIVITIES = [
  { key: 'sedentary', label: 'Hareketsiz', factor: 1.2 },
  { key: 'light', label: 'Hafif', factor: 1.375 },
  { key: 'moderate', label: 'Orta', factor: 1.55 },
  { key: 'active', label: 'Aktif', factor: 1.725 },
  { key: 'very_active', label: 'Çok Aktif', factor: 1.9 },
];

const GOAL_TYPES = [
  { key: 'lose', label: 'Kilo Ver', delta: -400 },
  { key: 'maintain', label: 'Koru', delta: 0 },
  { key: 'gain', label: 'Kilo Al', delta: 350 },
];

export default function ProfileScreen() {
  const { user, setUser, logout } = useAuth();
  const [fullName, setFullName] = useState(user?.FullName || '');
  const [age, setAge] = useState(user?.Age ? String(user.Age) : '');
  const [heightCm, setHeightCm] = useState(user?.HeightCm ? String(user.HeightCm) : '');
  const [weightKg, setWeightKg] = useState(user?.WeightKg ? String(user.WeightKg) : '');
  const [gender, setGender] = useState(user?.Gender || 'male');
  const [activityLevel, setActivityLevel] = useState(user?.ActivityLevel || 'moderate');
  const [goalType, setGoalType] = useState('maintain');
  const [formulaNote, setFormulaNote] = useState('');
  const [dailyCalories, setDailyCalories] = useState('2000');
  const [proteinGrams, setProteinGrams] = useState('120');
  const [carbsGrams, setCarbsGrams] = useState('220');
  const [fatGrams, setFatGrams] = useState('65');
  const [isPrivate, setIsPrivate] = useState(Boolean(user?.IsPrivate));
  const [saving, setSaving] = useState(false);
  const [weightPoints, setWeightPoints] = useState([]);
  const [weightError, setWeightError] = useState(false);
  const [waterGoal, setWaterGoal] = useState('2500');
  const [reminders, setReminders] = useState(false);
  const [changingReminders, setChangingReminders] = useState(false);

  const loadWeight = useCallback(async () => {
    try {
      const { data } = await api.get('/weight', { params: { days: 365 } });
      setWeightPoints(data.points || []);
      setWeightError(false);
    } catch {
      setWeightError(true);
    }
  }, []);

  useFocusEffect(useCallback(() => { loadWeight(); }, [loadWeight]));

  useEffect(() => {
    getWaterGoal(user.Id).then((ml) => setWaterGoal(String(ml))).catch(() => {});
    getRemindersEnabled().then(setReminders).catch(() => {});
  }, [user.Id]);

  async function updateReminders(enabled) {
    setChangingReminders(true);
    try {
      const ok = await setRemindersEnabled(enabled);
      setReminders(enabled && ok);
      if (!ok) Alert.alert('İzin gerekli', 'Bildirimler için cihaz ayarlarından izin verebilirsiniz.');
    } catch {
      setReminders(false);
      Alert.alert('Hata', 'Hatırlatmalar ayarlanamadı.');
    } finally {
      setChangingReminders(false);
    }
  }

  async function updateWaterGoal() {
    try {
      await saveWaterGoal(user.Id, Number(waterGoal));
      Alert.alert('Kaydedildi', 'Günlük su hedefi güncellendi.');
    } catch (err) {
      Alert.alert('Hata', err.message);
    }
  }

  useEffect(() => {
    api.get('/users/goals')
      .then(({ data }) => {
        if (data.goal) {
          setDailyCalories(String(Math.round(data.goal.DailyCalories)));
          setProteinGrams(String(Math.round(data.goal.ProteinGrams)));
          setCarbsGrams(String(Math.round(data.goal.CarbsGrams)));
          setFatGrams(String(Math.round(data.goal.FatGrams)));
          if (data.goal.GoalType) setGoalType(data.goal.GoalType);
        }
      })
      .catch(() => {});
  }, []);

  const h = Number(heightCm) || 0;
  const w = Number(weightKg) || 0;
  const bmi = h > 80 && w > 25 ? (w / Math.pow(h / 100, 2)).toFixed(1) : null;
  const bmiLabel = bmi
    ? Number(bmi) < 18.5
      ? 'Zayıf'
      : Number(bmi) < 25
        ? 'Normal'
        : Number(bmi) < 30
          ? 'Fazla Kilolu'
          : 'Obez'
    : 'Ölçü Girin';

  const initials = (fullName || user?.FullName || 'CA')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  function autoCalculateGoals() {
    const a = Number(age) || 0;
    if (a < 10 || h < 80 || w < 25) {
      return Alert.alert('Eksik Ölçü', 'Öneri için yaş, boy (cm) ve kilo (kg) değerlerini girin.');
    }
    const base = gender === 'female'
      ? 10 * w + 6.25 * h - 5 * a - 161
      : 10 * w + 6.25 * h - 5 * a + 5;
    const actObj = ACTIVITIES.find((x) => x.key === activityLevel) || ACTIVITIES[2];
    const goalObj = GOAL_TYPES.find((x) => x.key === goalType) || GOAL_TYPES[1];
    const tdee = Math.round(base * actObj.factor);
    const targetKcal = Math.max(1200, Math.round((tdee + goalObj.delta) / 10) * 10);
    const prot = Math.round(w * 1.8);
    const fat = Math.round((targetKcal * 0.25) / 9);
    const carbs = Math.max(50, Math.round((targetKcal - prot * 4 - fat * 9) / 4));

    setDailyCalories(String(targetKcal));
    setProteinGrams(String(prot));
    setCarbsGrams(String(carbs));
    setFatGrams(String(fat));
    setFormulaNote(
      `Mifflin-St Jeor • BMR: ${Math.round(base)} kcal × ${actObj.factor} (${actObj.label}) = ${tdee} kcal (${goalObj.delta >= 0 ? '+' : ''}${goalObj.delta} kcal hedef farkı)`
    );
    Alert.alert(
      'Hedef Hesaplandı',
      `Bazal Metabolizma (BMR): ${Math.round(base)} kcal\nGünlük Harcama (TDEE): ${tdee} kcal\nÖnerilen Hedef (${goalObj.label}): ${targetKcal} kcal`
    );
  }

  async function saveAll() {
    setSaving(true);
    try {
      const profRes = await api.put('/users/profile', {
        fullName: fullName.trim() || undefined,
        age: age ? Number(age) : null,
        gender,
        heightCm: heightCm ? Number(heightCm) : null,
        weightKg: weightKg ? Number(weightKg.replace(',', '.')) : null,
        weightDate: localDate(),
        activityLevel,
        isPrivate,
      });
      if (profRes.data.user) setUser(profRes.data.user);
      await loadWeight();
      await api.put('/users/goals', {
        dailyCalories: Number(dailyCalories) || 2000,
        proteinGrams: Number(proteinGrams) || 120,
        carbsGrams: Number(carbsGrams) || 220,
        fatGrams: Number(fatGrams) || 65,
        goalType,
      });
      Alert.alert('Kaydedildi', 'Profil bilgileriniz ve günlük hedefleriniz güncellendi.');
    } catch (err) {
      Alert.alert('Hata', err.response?.data?.error || 'Bilgiler kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.pageTitle}>Profil</Text>

        <View style={styles.profileHero}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{fullName || user?.FullName}</Text>
            <Text style={styles.email}>{user?.Email}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Kilo Değişimi</Text>
          <Text style={styles.subText}>Son 12 ay · Profilde değişen kilo kaydedilir.</Text>
          {weightError ? (
            <Text style={styles.subText}>Kilo geçmişi yüklenemedi.</Text>
          ) : (
            <>
              {weightPoints.length > 1 && (
                <Text style={[styles.subText, { color: colors.primary }]}>
                  Değişim: {(Number(weightPoints[weightPoints.length - 1].WeightKg) - Number(weightPoints[0].WeightKg)).toFixed(1)} kg
                </Text>
              )}
              <WeightChart points={weightPoints} />
            </>
          )}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Boy</Text>
            <Text style={styles.statVal}>{h > 0 ? `${h} cm` : '—'}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Kilo</Text>
            <Text style={styles.statVal}>{w > 0 ? `${w} kg` : '—'}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>VKİ (BMI)</Text>
            <Text style={[styles.statVal, { color: colors.primary }]}>{bmi || '—'}</Text>
            <Text style={styles.statSub}>{bmiLabel}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Günlük Su Hedefi</Text>
          <Text style={styles.subText}>Hedef bu cihazda saklanır.</Text>
          <TextInput style={[styles.input, { marginTop: 10 }]} keyboardType="number-pad" value={waterGoal} onChangeText={setWaterGoal} />
          <TouchableOpacity style={styles.calcBtn} onPress={updateWaterGoal}>
            <Text style={styles.calcBtnText}>Su hedefini kaydet (ml)</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.cardTitle}>Öğün Hatırlatmaları</Text>
              <Text style={styles.subText}>
                {Platform.OS === 'web'
                  ? '09.00, 13.00 ve 19.30 için bildirimler, sekme açıkken gönderilir.'
                  : 'Her gün 09.00, 13.00 ve 19.30 için yerel bildirimler.'}
              </Text>
            </View>
            <Switch value={reminders} disabled={changingReminders} onValueChange={updateReminders} trackColor={{ true: colors.primary }} />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Kişisel Bilgiler</Text>
          <Text style={styles.label}>Ad Soyad</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Ad Soyad" placeholderTextColor={colors.muted} />

          <View style={styles.row3}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Yaş</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={age} onChangeText={setAge} placeholder="25" placeholderTextColor={colors.muted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Boy (cm)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={heightCm} onChangeText={setHeightCm} placeholder="178" placeholderTextColor={colors.muted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Kilo (kg)</Text>
              <TextInput style={styles.input} keyboardType="numeric" value={weightKg} onChangeText={setWeightKg} placeholder="75" placeholderTextColor={colors.muted} />
            </View>
          </View>

          <Text style={styles.label}>Cinsiyet</Text>
          <View style={styles.chipRow}>
            {GENDERS.map((g) => (
              <TouchableOpacity key={g.key} onPress={() => setGender(g.key)} style={[styles.chip, gender === g.key && styles.chipActive]}>
                <Text style={[styles.chipText, gender === g.key && styles.chipTextActive]}>{g.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Aktivite Düzeyi</Text>
          <View style={styles.chipRow}>
            {ACTIVITIES.map((a) => (
              <TouchableOpacity key={a.key} onPress={() => setActivityLevel(a.key)} style={[styles.chip, activityLevel === a.key && styles.chipActive]}>
                <Text style={[styles.chipText, activityLevel === a.key && styles.chipTextActive]}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Günlük Beslenme Hedefleri</Text>
            <TouchableOpacity style={styles.calcBtn} onPress={autoCalculateGoals}>
              <Text style={styles.calcBtnText}>Otomatik Hesapla</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Hedef Tipi</Text>
          <View style={styles.chipRow}>
            {GOAL_TYPES.map((g) => (
              <TouchableOpacity key={g.key} onPress={() => setGoalType(g.key)} style={[styles.chip, goalType === g.key && styles.chipActive]}>
                <Text style={[styles.chipText, goalType === g.key && styles.chipTextActive]}>{g.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.row2}>
            <View style={styles.goalCell}>
              <Text style={styles.label}>Kalori (kcal)</Text>
              <TextInput style={[styles.input, { color: colors.primary, fontWeight: '700' }]} keyboardType="numeric" value={dailyCalories} onChangeText={setDailyCalories} />
            </View>
            <View style={styles.goalCell}>
              <Text style={styles.label}>Protein (g)</Text>
              <TextInput style={[styles.input, { color: colors.protein, fontWeight: '700' }]} keyboardType="numeric" value={proteinGrams} onChangeText={setProteinGrams} />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={styles.goalCell}>
              <Text style={styles.label}>Karbonhidrat (g)</Text>
              <TextInput style={[styles.input, { color: colors.carbs, fontWeight: '700' }]} keyboardType="numeric" value={carbsGrams} onChangeText={setCarbsGrams} />
            </View>
            <View style={styles.goalCell}>
              <Text style={styles.label}>Yağ (g)</Text>
              <TextInput style={[styles.input, { color: colors.fat, fontWeight: '700' }]} keyboardType="numeric" value={fatGrams} onChangeText={setFatGrams} />
            </View>
          </View>
          {!!formulaNote && (
            <View style={styles.formulaBox}>
              <Text style={styles.formulaText}>{formulaNote}</Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.cardTitle}>Gizli Hesap</Text>
              <Text style={styles.subText}>Yüklediğiniz fotoğraflar ve verileriniz sadece size görünür.</Text>
            </View>
            <Switch value={isPrivate} onValueChange={setIsPrivate} trackColor={{ true: colors.primary }} />
          </View>
        </View>

        <TouchableOpacity style={styles.saveBtn} onPress={saveAll} disabled={saving}>
          <Text style={styles.saveText}>{saving ? 'Kaydediliyor...' : 'Tüm Değişiklikleri Kaydet'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>Çıkış Yap</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40 },
  pageTitle: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 4, marginBottom: 14 },
  profileHero: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.mintSurface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.mintBorder, marginBottom: 12,
  },
  avatar: {
    width: 58, height: 58, borderRadius: 29, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: colors.onPrimary, fontSize: 22, fontWeight: '900' },
  name: { color: colors.text, fontSize: 19, fontWeight: '800' },
  email: { color: colors.muted, fontSize: 13, marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statBox: {
    flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  statLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  statVal: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 4 },
  statSub: { color: colors.muted, fontSize: 10, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 14 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  subText: { color: colors.muted, fontSize: 12, marginTop: 2 },
  calcBtn: { backgroundColor: colors.cardAlt, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.primary },
  calcBtnText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', marginBottom: 5 },
  input: {
    backgroundColor: colors.cardAlt, color: colors.text, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12, fontSize: 15,
  },
  row3: { flexDirection: 'row', gap: 8 },
  row2: { flexDirection: 'row', gap: 10 },
  goalCell: { flex: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, backgroundColor: colors.cardAlt },
  chipActive: { backgroundColor: colors.primary },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.onPrimary },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  saveBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginBottom: 10 },
  saveText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
  logoutBtn: { borderWidth: 1, borderColor: colors.danger, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  logoutText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
  formulaBox: { backgroundColor: colors.bg, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.border, marginTop: 2 },
  formulaText: { color: colors.muted, fontSize: 11, lineHeight: 16 },
});
