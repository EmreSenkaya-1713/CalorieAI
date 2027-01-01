import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, View, Text, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { Alert } from '../services/alerts';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import api from '../api/client';
import { getWaterGoal, localDate } from '../services/trackerPreferences';
import { useAuth } from '../context/AuthContext';
import { CalorieRing, MacroBar, WeeklyChart } from '../components/MacroCharts';
import { colors, mealTypeLabels } from '../theme/colors';

const MEAL_SLOTS = [
  { key: 'breakfast', icon: '🍳' },
  { key: 'lunch', icon: '🥗' },
  { key: 'dinner', icon: '🍽️' },
  { key: 'snack', icon: '🍎' },
];

export default function DashboardScreen({ navigation }) {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [trends, setTrends] = useState([]);
  const [water, setWater] = useState({ totalMl: 0, goalMl: 2500 });
  const [rangeDays, setRangeDays] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [summaryError, setSummaryError] = useState(false);
  const loadVersion = useRef(0);
  const waterBusy = useRef(false);
  const [waterSaving, setWaterSaving] = useState(false);

  const loadData = useCallback(async (days = rangeDays) => {
    const version = ++loadVersion.current;
    setRefreshing(true);
    try {
      const [sumRes, trRes, wRes] = await Promise.allSettled([
        api.get('/dashboard/summary', { params: { date: localDate() } }),
        api.get('/dashboard/trends', { params: { days, date: localDate() } }),
        api.get('/water', { params: { date: localDate() } }),
      ]);
      if (version !== loadVersion.current) return;
      setSummaryError(sumRes.status !== 'fulfilled');
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value.data);
      if (trRes.status === 'fulfilled') setTrends(trRes.value.data.points || []);
      if (wRes.status === 'fulfilled') {
        const goalMl = await getWaterGoal(user?.Id).catch(() => 2500);
        if (version === loadVersion.current) setWater({ ...wRes.value.data, goalMl });
      }
    } catch {
      // keep existing state on offline error
    } finally {
      if (version === loadVersion.current) setRefreshing(false);
    }
  }, [rangeDays, user?.Id]);

  async function updateWater(amountMl) {
    if (waterBusy.current) return;
    waterBusy.current = true;
    setWaterSaving(true);
    try {
      const date = localDate();
      const { data } = amountMl
        ? await api.post('/water', { amountMl, date })
        : await api.delete('/water/last', { params: { date } });
      setWater((prev) => ({ ...data, goalMl: prev.goalMl }));
    } catch {
      Alert.alert('Hata', 'Su kaydı güncellenemedi. Bağlantınızı kontrol edin.');
    } finally {
      waterBusy.current = false;
      setWaterSaving(false);
    }
  }

  useFocusEffect(useCallback(() => { loadData(rangeDays); }, [loadData, rangeDays]));

  function switchRange(days) {
    setRangeDays(days);
    if (days === rangeDays) loadData(days);
  }

  const goal = summary?.goal || { DailyCalories: 2000, ProteinGrams: 120, CarbsGrams: 220, FatGrams: 65 };
  const consumed = summary?.consumed || { ConsumedCalories: 0, Protein: 0, Carbs: 0, Fat: 0 };
  const byTypeMap = (summary?.byMealType || []).reduce((acc, row) => {
    acc[row.MealType] = row;
    return acc;
  }, {});

  const avgKcal = trends.length
    ? Math.round(trends.reduce((s, p) => s + (Number(p.Calories) || 0), 0) / trends.length)
    : 0;

  const todayIso = localDate();
  const visibleTrends = rangeDays === 1
    ? trends.filter((pt) => String(pt.Date).slice(0, 10) === todayIso)
    : trends;

  const trendsByDate = trends.reduce((acc, pt) => {
    acc[String(pt.Date).slice(0, 10)] = pt;
    return acc;
  }, {});

  const calendarDays = Array.from({ length: rangeDays }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = localDate(i);
    const entry = trendsByDate[iso] || null;
    return {
      iso,
      dayNum: d.getDate(),
      monthShort: d.toLocaleDateString('tr-TR', { month: 'short' }),
      fullLabel: d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' }),
      kcal: Math.round(Number(entry?.Calories) || 0),
      protein: Math.round(Number(entry?.Protein) || 0),
      carbs: Math.round(Number(entry?.Carbs) || 0),
      fat: Math.round(Number(entry?.Fat) || 0),
      hasData: Boolean(entry && Number(entry.Calories) > 0),
    };
  });

  function openDayInHistory(isoDate) {
    navigation.navigate('History', { selectedDate: isoDate });
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(rangeDays)} tintColor={colors.primary} />}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>Merhaba, {user?.FullName?.split(' ')[0] || 'Sporcu'}</Text>
            <Text style={styles.date}>
              {new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </Text>
          </View>
          <TouchableOpacity style={styles.scanChip} onPress={() => navigation.navigate('Scan')}>
            <Text style={styles.scanChipText}>+ Öğün Tara</Text>
          </TouchableOpacity>
        </View>

        {summaryError && (
          <Text style={{ color: colors.danger, marginBottom: 10 }}>
            Günlük özet yüklenemedi. Yenilemek için ekranı aşağı çekin.
          </Text>
        )}

        <View style={styles.heroCard}>
          <View style={styles.heroSide}>
            <Text style={styles.sideLabel}>Alınan</Text>
            <Text style={styles.sideVal}>{Math.round(consumed.ConsumedCalories)}</Text>
            <Text style={styles.sideUnit}>kcal</Text>
          </View>

          <CalorieRing consumed={consumed.ConsumedCalories} goal={goal.DailyCalories} />

          <View style={styles.heroSide}>
            <Text style={styles.sideLabel}>Hedef</Text>
            <Text style={styles.sideVal}>{Math.round(goal.DailyCalories)}</Text>
            <Text style={styles.sideUnit}>kcal</Text>
          </View>
        </View>

        <View style={styles.macroRow}>
          <MacroBar label="Protein" value={consumed.Protein} goal={goal.ProteinGrams} color={colors.protein} />
          <MacroBar label="Karbonhidrat" value={consumed.Carbs} goal={goal.CarbsGrams} color={colors.carbs} />
          <MacroBar label="Yağ" value={consumed.Fat} goal={goal.FatGrams} color={colors.fat} />
        </View>

        <View style={[styles.card, styles.waterCard]}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>💧 Su Takibi</Text>
            <Text style={styles.waterText}>
              {(water.totalMl / 1000).toFixed(2)} / {(water.goalMl / 1000).toFixed(1)} L
            </Text>
          </View>
          <View style={styles.waterTrack}>
            <View
              style={[
                styles.waterFill,
                { width: `${Math.min(100, Math.round((water.totalMl / Math.max(water.goalMl, 1)) * 100))}%` },
              ]}
            />
          </View>
          <View style={styles.waterBtnRow}>
            <TouchableOpacity style={styles.waterBtn} disabled={waterSaving} onPress={() => updateWater(250)}>
              <Text style={styles.waterBtnText}>+250 ml</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.waterBtn} disabled={waterSaving} onPress={() => updateWater(500)}>
              <Text style={styles.waterBtnText}>+500 ml</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.waterUndoBtn} disabled={waterSaving} onPress={() => updateWater()}>
              <Text style={styles.waterUndoText}>Geri Al</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.card, styles.mealsCard]}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Bugünkü Öğünler</Text>
            <TouchableOpacity onPress={() => navigation.navigate('History')}>
              <Text style={styles.linkText}>Tümünü Gör</Text>
            </TouchableOpacity>
          </View>

          {MEAL_SLOTS.map((slot, i) => {
            const entry = byTypeMap[slot.key];
            const kcal = Math.round(entry?.Calories || 0);
            const count = entry?.MealCount || 0;
            return (
              <TouchableOpacity
                key={slot.key}
                style={[styles.slotRow, i === MEAL_SLOTS.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => navigation.navigate('Scan')}
              >
                <View style={styles.slotLeft}>
                  <View style={styles.slotIconBox}>
                    <Text style={{ fontSize: 18 }}>{slot.icon}</Text>
                  </View>
                  <View>
                    <Text style={styles.slotTitle}>{mealTypeLabels[slot.key]}</Text>
                    <Text style={styles.slotSub}>
                      {count > 0 ? `${count} kayıt` : 'Henüz eklenmedi'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.slotKcal, kcal === 0 && { color: colors.muted }]}>
                  {kcal} kcal
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.card, styles.trendsCard]}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Kalori Geçmişi</Text>
            <View style={styles.toggleRow}>
              <TouchableOpacity
                onPress={() => switchRange(1)}
                style={[styles.toggleChip, rangeDays === 1 && styles.toggleActive]}
              >
                <Text style={[styles.toggleText, rangeDays === 1 && styles.toggleTextActive]}>Bugün</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => switchRange(30)}
                style={[styles.toggleChip, rangeDays === 30 && styles.toggleActive]}
              >
                <Text style={[styles.toggleText, rangeDays === 30 && styles.toggleTextActive]}>1 Ay</Text>
              </TouchableOpacity>
            </View>
          </View>

          <WeeklyChart points={visibleTrends} goal={goal.DailyCalories} />
          <Text style={styles.chartNote}>
            {rangeDays === 1
              ? `Bugün: ${Math.round(consumed.ConsumedCalories)} kcal • Bir güne dokunarak o gün yediklerini gör`
              : `Ortalama: ${avgKcal} kcal • Bir güne dokunarak o gün yediklerini gör`}
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayStrip}
          >
            {calendarDays.map((day) => {
              const over = day.kcal > goal.DailyCalories;
              const isToday = day.iso === todayIso;
              return (
                <TouchableOpacity
                  key={day.iso}
                  style={[
                    styles.dayPill,
                    day.hasData && styles.dayPillFilled,
                    isToday && styles.dayPillToday,
                  ]}
                  onPress={() => openDayInHistory(day.iso)}
                >
                  <Text style={styles.dayPillMonth}>{day.monthShort}</Text>
                  <Text style={[styles.dayPillNum, isToday && { color: colors.primary }]}>
                    {day.dayNum}
                  </Text>
                  <Text
                    style={[
                      styles.dayPillKcal,
                      day.hasData && { color: over ? colors.danger : colors.primary },
                    ]}
                  >
                    {day.hasData ? day.kcal : '—'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {visibleTrends.length > 0 && (
            <View style={styles.dayList}>
              {[...visibleTrends].reverse().map((pt) => {
                const dateStr = String(pt.Date).slice(0, 10);
                const pretty = new Date(`${dateStr}T12:00:00`).toLocaleDateString('tr-TR', {
                  day: 'numeric',
                  month: 'long',
                  weekday: 'short',
                });
                const over = Number(pt.Calories) > goal.DailyCalories;
                return (
                  <TouchableOpacity
                    key={dateStr}
                    style={styles.dayRow}
                    onPress={() => openDayInHistory(dateStr)}
                  >
                    <View>
                      <Text style={styles.dayDate}>{pretty}</Text>
                      <Text style={styles.dayMacros}>
                        P: {Math.round(pt.Protein)}g • K: {Math.round(pt.Carbs)}g • Y: {Math.round(pt.Fat)}g
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.dayKcal, over && { color: colors.danger }]}>
                        {Math.round(pt.Calories)} kcal
                      </Text>
                      <Text style={styles.dayTapHint}>Detay →</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, marginBottom: 16 },
  greeting: { color: colors.text, fontSize: 23, fontWeight: '800' },
  date: { color: colors.muted, fontSize: 13, marginTop: 2, textTransform: 'capitalize' },
  scanChip: { backgroundColor: colors.primary, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  scanChipText: { color: colors.onPrimary, fontWeight: '800', fontSize: 13 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.mintSurface,
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.mintBorder,
    marginBottom: 12,
  },
  heroSide: { alignItems: 'center', minWidth: 64 },
  sideLabel: { color: colors.muted, fontSize: 12 },
  sideVal: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 2 },
  sideUnit: { color: colors.muted, fontSize: 11 },
  macroRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  waterCard: { backgroundColor: colors.blueSurface, borderColor: colors.blueBorder },
  mealsCard: { backgroundColor: colors.peachSurface },
  trendsCard: { backgroundColor: colors.lilacSurface },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  linkText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  slotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  slotLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  slotIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  slotSub: { color: colors.muted, fontSize: 12, marginTop: 1 },
  slotKcal: { color: colors.primary, fontSize: 15, fontWeight: '800' },
  toggleRow: { flexDirection: 'row', gap: 6 },
  toggleChip: { backgroundColor: colors.cardAlt, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  toggleActive: { backgroundColor: colors.primary },
  toggleText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  toggleTextActive: { color: colors.onPrimary },
  chartNote: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 4, marginBottom: 8 },
  dayList: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 10, paddingTop: 6 },
  dayStrip: { gap: 8, paddingVertical: 8 },
  dayPill: {
    width: 58,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  dayPillFilled: { backgroundColor: colors.cardAlt },
  dayPillToday: { borderColor: colors.primary, borderWidth: 1.5 },
  dayPillMonth: { color: colors.muted, fontSize: 10, textTransform: 'capitalize' },
  dayPillNum: { color: colors.text, fontSize: 16, fontWeight: '800', marginVertical: 2 },
  dayPillKcal: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  dayTapHint: { color: colors.accent, fontSize: 10, fontWeight: '600', marginTop: 2 },
  waterText: { color: colors.accent, fontSize: 14, fontWeight: '800' },
  waterTrack: { height: 10, backgroundColor: colors.cardAlt, borderRadius: 6, overflow: 'hidden', marginBottom: 12 },
  waterFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 6 },
  waterBtnRow: { flexDirection: 'row', gap: 8 },
  waterBtn: { flex: 1, backgroundColor: colors.blueSurface, borderRadius: 10, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.accent },
  waterBtnText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  waterUndoBtn: { paddingHorizontal: 14, backgroundColor: colors.cardAlt, borderRadius: 10, justifyContent: 'center' },
  waterUndoText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  dayDate: { color: colors.text, fontSize: 13, fontWeight: '700' },
  dayMacros: { color: colors.muted, fontSize: 11, marginTop: 1 },
  dayKcal: { color: colors.primary, fontSize: 14, fontWeight: '800' },
});
