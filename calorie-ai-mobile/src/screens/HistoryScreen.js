import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, View, Text, TouchableOpacity, StyleSheet, RefreshControl, Modal, ScrollView, TextInput, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { Alert } from '../services/alerts';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import api, { API_BASE_URL } from '../api/client';
import { localDate } from '../services/trackerPreferences';
import { colors, mealTypeLabels } from '../theme/colors';

const SERVER_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, '');

function mealImageUrl(path) {
  if (!path || typeof path !== 'string') return null;
  return /^https?:\/\//i.test(path) ? path : `${SERVER_BASE_URL}/${path.replace(/^\/+/, '')}`;
}

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const FILTERS = [
  { key: 'all', label: 'Tümü' },
  { key: 'today', label: 'Bugün' },
  { key: 'yesterday', label: 'Dün' },
];

function formatDateOffset(daysAgo = 0) {
  return localDate(daysAgo);
}

function defaultMealTypeByHour() {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 22) return 'dinner';
  return 'snack';
}

function calcMacros(per100g, grams) {
  const factor = Math.max(0, Number(grams) || 0) / 100;
  return {
    calories: Math.round((Number(per100g?.calories) || 0) * factor),
    protein: Math.round((Number(per100g?.protein) || 0) * factor * 10) / 10,
    carbs: Math.round((Number(per100g?.carbs) || 0) * factor * 10) / 10,
    fat: Math.round((Number(per100g?.fat) || 0) * factor * 10) / 10,
  };
}

function emptyItem() {
  return {
    foodItemId: null,
    foodName: '',
    portionGrams: '100',
    per100g: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    source: 'manual',
    nutritionReady: false,
  };
}

export default function HistoryScreen({ route, navigation }) {
  const [meals, setMeals] = useState([]);
  const [frequent, setFrequent] = useState([]);
  const [foodCatalog, setFoodCatalog] = useState([]);
  const [catalogQuery, setCatalogQuery] = useState(null);
  const [searchError, setSearchError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const loadVersion = useRef(0);
  const [filter, setFilter] = useState('all');
  const [selectedDate, setSelectedDate] = useState(null);

  // Add / Edit modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [mealType, setMealType] = useState(defaultMealTypeByHour);
  const [mealDate, setMealDate] = useState(formatDateOffset(0));
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([emptyItem()]);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(null);
  const [saving, setSaving] = useState(false);

  const searchText = activeSuggestIdx == null ? null : (items[activeSuggestIdx]?.foodName || '').trim();
  useEffect(() => {
    if (searchText == null) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/foods', { params: { q: searchText } });
        if (!cancelled) {
          setFoodCatalog(data.foods || []);
          setCatalogQuery(searchText);
          setSearchError(false);
        }
      } catch {
        if (!cancelled) {
          setFoodCatalog([]);
          setCatalogQuery(searchText);
          setSearchError(true);
        }
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [searchText]);

  const load = useCallback(async (activeFilter = filter, customDate = selectedDate) => {
    const version = ++loadVersion.current;
    setLoading(true);
    try {
      let query = '';
      if (customDate) {
        query = `?date=${customDate}`;
      } else if (activeFilter === 'today') {
        query = `?date=${formatDateOffset(0)}`;
      } else if (activeFilter === 'yesterday') {
        query = `?date=${formatDateOffset(1)}`;
      }
      const [mRes, fRes] = await Promise.allSettled([
        api.get(`/meals${query}`),
        api.get('/foods/frequent'),
      ]);
      if (version !== loadVersion.current) return;
      setLoadError(mRes.status !== 'fulfilled');
      if (mRes.status === 'fulfilled') setMeals(mRes.value.data.meals || []);
      if (fRes.status === 'fulfilled') setFrequent(fRes.value.data.foods || []);
    } catch {
      if (version === loadVersion.current) setLoadError(true);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [filter, selectedDate]);

  useFocusEffect(
    useCallback(() => {
      const incomingDate = route?.params?.selectedDate || null;
      if (incomingDate) {
        setSelectedDate(incomingDate);
        setFilter('custom');
        load('custom', incomingDate);
      } else {
        load(filter, selectedDate);
      }
    }, [route?.params?.selectedDate, load, filter, selectedDate])
  );

  function changeFilter(key) {
    setSelectedDate(null);
    setFilter(key);
    navigation?.setParams?.({ selectedDate: undefined });
    load(key, null);
  }

  function openAddModal(initialItem = null) {
    setEditingId(null);
    setMealType(defaultMealTypeByHour());
    setMealDate(selectedDate || formatDateOffset(filter === 'yesterday' ? 1 : 0));
    setNotes('');
    setActiveSuggestIdx(null);
    setItems([initialItem || emptyItem()]);
    setModalVisible(true);
  }

  function quickAddFrequent(freq) {
    const grams = Math.max(10, Math.round(Number(freq.AvgPortionGrams) || 100));
    const per100g = {
      calories: Number(freq.CaloriesPer100g) || 0,
      protein: Number(freq.ProteinPer100g) || 0,
      carbs: Number(freq.CarbsPer100g) || 0,
      fat: Number(freq.FatPer100g) || 0,
    };
    const macros = calcMacros(per100g, grams);
    openAddModal({
      foodItemId: freq.FoodItemId ?? null,
      foodName: freq.FoodName,
      portionGrams: String(grams),
      per100g,
      ...macros,
      source: freq.FoodItemId ? 'database' : 'manual',
      nutritionReady: true,
    });
  }

  function openEditModal(meal) {
    setEditingId(meal.Id);
    setMealType(meal.MealType || 'lunch');
    setMealDate(String(meal.MealDate).slice(0, 10));
    setNotes(meal.Notes || '');
    setActiveSuggestIdx(null);
    setItems(
      (meal.items && meal.items.length ? meal.items : [emptyItem()]).map((it) => {
        const grams = Math.max(1, Number(it.PortionGrams ?? 100));
        const per100g = {
          calories: ((Number(it.Calories) || 0) * 100) / grams,
          protein: ((Number(it.Protein) || 0) * 100) / grams,
          carbs: ((Number(it.Carbs) || 0) * 100) / grams,
          fat: ((Number(it.Fat) || 0) * 100) / grams,
        };
        return {
          foodItemId: it.FoodItemId ?? null,
          foodName: String(it.FoodName ?? ''),
          portionGrams: String(Math.round(grams)),
          per100g,
          calories: Math.round(Number(it.Calories) || 0),
          protein: Math.round((Number(it.Protein) || 0) * 10) / 10,
          carbs: Math.round((Number(it.Carbs) || 0) * 10) / 10,
          fat: Math.round((Number(it.Fat) || 0) * 10) / 10,
          source: it.Source ?? 'database',
          nutritionReady: true,
        };
      })
    );
    setModalVisible(true);
  }

  function handleNameChange(idx, text) {
    setActiveSuggestIdx(idx);
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (it.source === 'database' || it.foodItemId != null) {
          return { ...emptyItem(), portionGrams: it.portionGrams, foodName: text };
        }
        return { ...it, foodName: text };
      })
    );
  }

  function updateManualNutrition(idx, field, text) {
    const clean = text.replace(',', '.');
    if (!/^\d*\.?\d*$/.test(clean)) return;
    setItems((prev) => prev.map((it, i) => {
      if (i !== idx) return it;
      const per100g = { ...it.per100g, [field]: clean };
      return {
        ...it, per100g, ...calcMacros(per100g, it.portionGrams),
        nutritionReady: field === 'calories' ? clean !== '' && clean !== '.' : it.nutritionReady,
      };
    }));
  }

  function selectCatalogFood(idx, food) {
    setActiveSuggestIdx(null);
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const grams = Math.max(1, Number(it.portionGrams) || Number(food.DefaultPortionG) || 100);
        const per100g = {
          calories: Number(food.CaloriesPer100g) || 0,
          protein: Number(food.ProteinPer100g) || 0,
          carbs: Number(food.CarbsPer100g) || 0,
          fat: Number(food.FatPer100g) || 0,
        };
        const macros = calcMacros(per100g, grams);
        return {
          ...it,
          foodItemId: food.Id,
          foodName: food.NameTr,
          portionGrams: String(Math.round(grams)),
          per100g,
          ...macros,
          source: 'database',
          nutritionReady: true,
        };
      })
    );
  }

  function handlePortionChange(idx, gramsText) {
    const clean = gramsText.replace(',', '.');
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const macros = calcMacros(it.per100g, clean);
        return { ...it, portionGrams: clean, ...macros };
      })
    );
  }

  function removeItem(idx) {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function saveMeal() {
    if (items.some((it) => it.foodName.trim() && !it.nutritionReady)) {
      return Alert.alert('Eksik bilgi', 'Yemek önerilerinden birini seçin veya elle 100 g için kalori değerini girin.');
    }
    const validItems = items
      .filter((it) => it.foodName.trim().length > 0)
      .map((it) => ({
        foodItemId: it.foodItemId,
        foodName: it.foodName.trim(),
        portionGrams: Math.max(1, Number(it.portionGrams) || 100),
        calories: Math.max(0, Number(it.calories) || 0),
        protein: Math.max(0, Number(it.protein) || 0),
        carbs: Math.max(0, Number(it.carbs) || 0),
        fat: Math.max(0, Number(it.fat) || 0),
        source: it.source || 'database',
      }));

    if (validItems.length === 0) {
      return Alert.alert('Eksik Bilgi', 'En az bir yemek seçin veya adını yazın.');
    }

    setSaving(true);
    try {
      const payload = {
        mealType,
        mealDate: /^\d{4}-\d{2}-\d{2}$/.test(mealDate) ? mealDate : formatDateOffset(0),
        notes: notes.trim() || null,
        items: validItems,
      };
      if (editingId) {
        await api.put(`/meals/${editingId}`, payload);
      } else {
        await api.post('/meals', payload);
      }
      setModalVisible(false);
      await load(filter, selectedDate);
    } catch (err) {
      Alert.alert('Hata', err.response?.data?.error || 'Öğün kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(id) {
    Alert.alert('Öğünü Sil', 'Bu öğün kaydı silinsin mi?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/meals/${id}`);
            setMeals((prev) => prev.filter((m) => m.Id !== id));
          } catch {
            Alert.alert('Hata', 'Öğün silinemedi.');
          }
        },
      },
    ]);
  }

  const modalTotalKcal = items.reduce((s, it) => s + (Number(it.calories) || 0), 0);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={meals}
        keyExtractor={(item) => String(item.Id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(filter)} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <View style={styles.topRow}>
              <Text style={styles.title}>Öğün Geçmişi</Text>
              <TouchableOpacity style={styles.addBtn} onPress={() => openAddModal()}>
                <Text style={styles.addBtnText}>+ Öğün Ekle</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.filterRow}>
              {FILTERS.map((f) => (
                <TouchableOpacity
                  key={f.key}
                  onPress={() => changeFilter(f.key)}
                  style={[styles.filterChip, filter === f.key && !selectedDate && styles.filterChipActive]}
                >
                  <Text style={[styles.filterText, filter === f.key && !selectedDate && styles.filterTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
              {!!selectedDate && (
                <TouchableOpacity
                  onPress={() => changeFilter('all')}
                  style={[styles.filterChip, styles.filterChipActive]}
                >
                  <Text style={[styles.filterText, styles.filterTextActive]}>
                    📅 {new Date(`${selectedDate}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} ✕
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {loadError && (
              <Text style={[styles.subItem, { color: colors.danger, marginBottom: 10 }]}>
                Öğünler yüklenemedi. Ekranı aşağı çekerek tekrar deneyin.
              </Text>
            )}

            {frequent.length > 0 && (
              <View style={styles.freqCard}>
                <Text style={styles.freqTitle}>⚡ Sık Tüketilenler (Hızlı Ekle)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 8 }}>
                  {frequent.map((f, i) => (
                    <TouchableOpacity
                      key={`${f.FoodName}-${i}`}
                      style={styles.freqChip}
                      onPress={() => quickAddFrequent(f)}
                    >
                      <Text style={styles.freqChipName}>{f.FoodName}</Text>
                      <Text style={styles.freqChipMeta}>
                        {Math.round(f.AvgPortionGrams)}g • {Math.round(f.AvgCalories)} kcal • {f.Frequency}x
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>
              {selectedDate
                ? `${new Date(`${selectedDate}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} için kayıtlı öğün yok.`
                : 'Bu filtre için kayıtlı öğün bulunmuyor.'}
            </Text>
            <TouchableOpacity style={styles.emptyAddBtn} onPress={() => openAddModal()}>
              <Text style={styles.addBtnText}>
                {selectedDate ? '+ Bu Güne Öğün Ekle' : '+ Öğün Ekle'}
              </Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.header}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                {!!mealImageUrl(item.ImageUrl) && (
                  <Image
                    source={{ uri: mealImageUrl(item.ImageUrl) }}
                    style={styles.thumb}
                    resizeMode="cover"
                    accessibilityLabel="Öğün fotoğrafı"
                  />
                )}
                <View>
                  <Text style={styles.type}>{mealTypeLabels[item.MealType] || item.MealType}</Text>
                  <Text style={styles.date}>{String(item.MealDate).slice(0, 10)}</Text>
                </View>
              </View>
              <Text style={styles.cal}>{Math.round(item.TotalCalories)} kcal</Text>
            </View>
            <Text style={styles.macros}>
              P: {Math.round(item.TotalProtein)}g • K: {Math.round(item.TotalCarbs)}g • Y: {Math.round(item.TotalFat)}g
            </Text>
            {(item.items || []).map((it, idx) => (
              <Text key={`${it.FoodName}-${idx}`} style={styles.subItem}>
                • {it.FoodName} ({Math.round(it.PortionGrams)}g) — {Math.round(it.Calories)} kcal
              </Text>
            ))}
            {!!item.Notes && <Text style={styles.notes}>Not: {item.Notes}</Text>}

            <View style={styles.actionsRow}>
              <TouchableOpacity style={styles.editAction} onPress={() => openEditModal(item)}>
                <Text style={styles.editActionText}>Düzenle</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.delAction} onPress={() => confirmDelete(item.Id)}>
                <Text style={styles.delActionText}>Sil</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{editingId ? 'Öğünü Düzenle' : 'Öğün Ekle'}</Text>
                <Text style={styles.modalSub}>
                  {new Date(`${mealDate}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} • Toplam: {Math.round(modalTotalKcal)} kcal
                </Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.closeText}>Kapat</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Öğün Türü</Text>
              <View style={styles.typeRow}>
                {MEAL_TYPES.map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setMealType(t)}
                    style={[styles.filterChip, mealType === t && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterText, mealType === t && styles.filterTextActive]}>
                      {mealTypeLabels[t]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Yemekler (İsim ve gramaj değiştirin — değerler otomatik hesaplanır)</Text>
              {items.map((it, idx) => {
                const suggestions = activeSuggestIdx === idx && catalogQuery === searchText
                  ? foodCatalog.slice(0, 6) : [];
                return (
                  <View key={`form-item-${idx}`} style={styles.formItem}>
                    <View style={styles.formItemHeader}>
                      <TextInput
                        style={[styles.input, { flex: 1, marginBottom: 0 }]}
                        placeholder="Yemek ara veya yaz (örn. Tavuk)"
                        placeholderTextColor={colors.muted}
                        value={it.foodName}
                        onFocus={() => setActiveSuggestIdx(idx)}
                        onChangeText={(v) => handleNameChange(idx, v)}
                      />
                      {items.length > 1 && (
                        <TouchableOpacity onPress={() => removeItem(idx)} style={{ padding: 8 }}>
                          <Text style={{ color: colors.danger, fontWeight: '800' }}>✕</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {suggestions.length > 0 && (
                      <View style={styles.suggestBox}>
                        {suggestions.map((food) => (
                          <TouchableOpacity
                            key={food.Id}
                            style={styles.suggestRow}
                            onPress={() => selectCatalogFood(idx, food)}
                          >
                            <Text style={styles.suggestName}>{food.NameTr}</Text>
                            <Text style={styles.suggestMeta}>
                              {Math.round(food.CaloriesPer100g)} kcal/100g
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}

                    {activeSuggestIdx === idx && catalogQuery === searchText && searchError && (
                      <Text style={styles.subItem}>Yemek araması yapılamadı. Değerleri elle girebilirsiniz.</Text>
                    )}

                    {it.source === 'manual' && (
                      <View style={{ marginTop: 10 }}>
                        <Text style={styles.label}>100 g için besin değerleri</Text>
                        {[
                          ['calories', 'Kalori (kcal)'], ['protein', 'Protein (g)'],
                          ['carbs', 'Karbonhidrat (g)'], ['fat', 'Yağ (g)'],
                        ].map(([field, label]) => (
                          <View key={field} style={styles.portionCalcRow}>
                            <Text style={styles.miniLabel}>{label}</Text>
                            <TextInput
                              style={styles.gramInput}
                              keyboardType="decimal-pad"
                              selectTextOnFocus
                              value={String(it.per100g[field] ?? '')}
                              onChangeText={(v) => updateManualNutrition(idx, field, v)}
                            />
                          </View>
                        ))}
                      </View>
                    )}

                    <View style={styles.portionCalcRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={styles.miniLabel}>Gramaj (g):</Text>
                        <TextInput
                          style={styles.gramInput}
                          keyboardType="numeric"
                          value={it.portionGrams}
                          onChangeText={(v) => handlePortionChange(idx, v)}
                        />
                      </View>
                      <Text style={styles.calcKcal}>{Math.round(it.calories)} kcal</Text>
                    </View>

                    <Text style={styles.calcMacros}>
                      P: {it.protein}g • K: {it.carbs}g • Y: {it.fat}g
                    </Text>
                  </View>
                );
              })}

              <TouchableOpacity
                style={styles.addMoreBtn}
                onPress={() => {
                  const nextIdx = items.length;
                  setItems((prev) => [...prev, emptyItem()]);
                  setActiveSuggestIdx(nextIdx);
                }}
              >
                <Text style={styles.addMoreText}>+ Yemek Ekle</Text>
              </TouchableOpacity>
            </ScrollView>

            <TouchableOpacity style={styles.saveBtn} onPress={saveMeal} disabled={saving}>
              <Text style={styles.saveBtnText}>{saving ? 'Kaydediliyor...' : 'Kaydet'}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, marginBottom: 12 },
  title: { color: colors.text, fontSize: 24, fontWeight: '800' },
  addBtn: { backgroundColor: colors.primary, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  addBtnText: { color: colors.onPrimary, fontWeight: '800', fontSize: 13 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.cardAlt },
  filterChipActive: { backgroundColor: colors.primary },
  filterText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: colors.onPrimary },
  freqCard: { backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border },
  freqTitle: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  freqChip: {
    backgroundColor: colors.cardAlt, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9,
    borderWidth: 1, borderColor: colors.border,
  },
  freqChipName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  freqChipMeta: { color: colors.muted, fontSize: 11, marginTop: 2 },
  empty: { color: colors.muted, textAlign: 'center', marginBottom: 12 },
  emptyBox: { alignItems: 'center', marginTop: 34, paddingHorizontal: 16 },
  emptyAddBtn: { backgroundColor: colors.primary, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10 },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.cardAlt },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  type: { color: colors.text, fontSize: 16, fontWeight: '700' },
  date: { color: colors.muted, fontSize: 12 },
  cal: { color: colors.primary, fontSize: 18, fontWeight: '800' },
  macros: { color: colors.accent, fontSize: 12, marginTop: 6, marginBottom: 6 },
  subItem: { color: colors.muted, fontSize: 13, marginTop: 2 },
  notes: { color: colors.text, fontSize: 12, marginTop: 6, fontStyle: 'italic' },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  editAction: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
  editActionText: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  delAction: { flex: 1, backgroundColor: colors.dangerSurface, borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
  delActionText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, borderTopWidth: 1, borderColor: colors.border },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  modalSub: { color: colors.primary, fontSize: 13, fontWeight: '700', marginTop: 2 },
  closeText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: { backgroundColor: colors.cardAlt, color: colors.text, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12, fontSize: 14 },
  formItem: { backgroundColor: colors.bg, borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  formItemHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  suggestBox: { backgroundColor: colors.cardAlt, borderRadius: 10, marginTop: 6, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  suggestRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  suggestName: { color: colors.text, fontSize: 13, fontWeight: '600' },
  suggestMeta: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  portionCalcRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  miniLabel: { color: colors.muted, fontSize: 13 },
  gramInput: { backgroundColor: colors.cardAlt, color: colors.text, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, width: 84, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  calcKcal: { color: colors.primary, fontSize: 17, fontWeight: '900' },
  calcMacros: { color: colors.accent, fontSize: 12, marginTop: 6 },
  addMoreBtn: { borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginBottom: 12 },
  addMoreText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  saveBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
  saveBtnText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
});
