import React, { useState } from 'react';
import {
  ScrollView, View, Text, TouchableOpacity, Image, TextInput, StyleSheet, ActivityIndicator, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import api from '../api/client';
import BarcodeScanner from '../components/BarcodeScanner';
import { localDate } from '../services/trackerPreferences';
import { Alert } from '../services/alerts';
import { colors, mealTypeLabels } from '../theme/colors';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];

function defaultMealTypeByHour() {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 22) return 'dinner';
  return 'snack';
}

export default function ScanScreen({ navigation }) {
  const [image, setImage] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mealType, setMealType] = useState(defaultMealTypeByHour);
  const [foodImageId, setFoodImageId] = useState(null);
  const [items, setItems] = useState([]);
  const [provider, setProvider] = useState('');

  function selectBarcodeProduct(food) {
    setImage(null);
    setFoodImageId(null);
    setMealType(defaultMealTypeByHour());
    setProvider('barcode');
    setItems([food]);
  }

  async function pickImage(fromCamera) {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return Alert.alert('İzin Gerekli', 'Kamera veya galeri erişimine izin verin.');
    }
    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.8, allowsEditing: true })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, allowsEditing: true });

    if (!result.canceled && result.assets?.[0]) {
      setImage(result.assets[0]);
      setItems([]);
      setFoodImageId(null);
      setProvider('');
      setMealType(defaultMealTypeByHour());
    }
  }

  async function analyze() {
    if (!image) return;
    setAnalyzing(true);
    try {
      const form = new FormData();
      if (Platform.OS === 'web') {
        const file = image.file || await (await fetch(image.uri)).blob();
        form.append('image', file, image.fileName || image.file?.name || 'meal.jpg');
      } else {
        form.append('image', {
          uri: image.uri,
          name: 'meal.jpg',
          type: image.mimeType || 'image/jpeg',
        });
      }
      const { data } = await api.post('/ai/analyze', form, {
        ...(Platform.OS === 'web' ? {} : { headers: { 'Content-Type': 'multipart/form-data' } }),
      });
      setFoodImageId(data.foodImageId);
      setProvider(data.provider || 'mock');
      setItems(data.items || []);
    } catch (err) {
      Alert.alert('Analiz Hatası', err.response?.data?.error || 'Fotoğraf analiz edilemedi.');
    } finally {
      setAnalyzing(false);
    }
  }

  function updatePortion(index, newGramsText) {
    const grams = Math.max(0, Number(newGramsText.replace(',', '.')) || 0);
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const factor = grams / 100;
        const p100 = item.per100g || { calories: 0, protein: 0, carbs: 0, fat: 0 };
        return {
          ...item,
          portionGrams: grams,
          calories: Math.round(p100.calories * factor),
          protein: Math.round(p100.protein * factor * 10) / 10,
          carbs: Math.round(p100.carbs * factor * 10) / 10,
          fat: Math.round(p100.fat * factor * 10) / 10,
        };
      })
    );
  }

  function updateName(index, foodName) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, foodName } : item)));
  }

  function removeItem(index) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function addManualItem() {
    setItems((prev) => [
      ...prev,
      {
        foodItemId: null,
        foodName: 'Yeni Yemek',
        portionGrams: 100,
        per100g: { calories: 150, protein: 6, carbs: 18, fat: 6 },
        calories: 150,
        protein: 6,
        carbs: 18,
        fat: 6,
        confidence: 1,
        source: 'manual',
      },
    ]);
  }

  async function saveMeal() {
    if (!items.length) return;
    setSaving(true);
    try {
      await api.post('/meals', {
        foodImageId,
        mealType,
        mealDate: localDate(),
        items: items.map((it) => ({
          foodItemId: it.foodItemId,
          foodName: (it.foodName || 'Yemek').trim(),
          portionGrams: Number(it.portionGrams) || 100,
          calories: Number(it.calories) || 0,
          protein: Number(it.protein) || 0,
          carbs: Number(it.carbs) || 0,
          fat: Number(it.fat) || 0,
          confidence: it.confidence,
          source: it.source || 'database',
        })),
      });
      Alert.alert('Kaydedildi', 'Öğün günlük takibinize eklendi.');
      setImage(null);
      setFoodImageId(null);
      setItems([]);
      setProvider('');
      navigation.navigate('Dashboard');
    } catch (err) {
      Alert.alert('Hata', err.response?.data?.error || 'Öğün kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  const totalCalories = items.reduce((s, x) => s + (Number(x.calories) || 0), 0);
  const totalProtein = Math.round(items.reduce((s, x) => s + (Number(x.protein) || 0), 0) * 10) / 10;
  const totalCarbs = Math.round(items.reduce((s, x) => s + (Number(x.carbs) || 0), 0) * 10) / 10;
  const totalFat = Math.round(items.reduce((s, x) => s + (Number(x.fat) || 0), 0) * 10) / 10;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>AI Yemek Tarayıcı</Text>
            <Text style={styles.subtitle}>Tabağını fotoğrafla, anında kalori & makroları gör.</Text>
          </View>
          <View style={styles.aiBadge}>
            <Text style={styles.aiBadgeText}>AI VISION</Text>
          </View>
        </View>

        <BarcodeScanner onProduct={selectBarcodeProduct} />

        {!image ? (
          <View style={styles.dropZone}>
            <View style={styles.iconCircle}>
              <Text style={{ fontSize: 34 }}>📸</Text>
            </View>
            <Text style={styles.dropTitle}>Öğününü Tara</Text>
            <Text style={styles.dropSub}>
              En iyi sonuç için tabağı üstten ve iyi ışıkta çekin.
            </Text>
            <View style={styles.btnRow}>
              <TouchableOpacity style={styles.actionBtn} onPress={() => pickImage(true)}>
                <Text style={styles.actionText}>📷 Kamera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, styles.secondaryBtn]} onPress={() => pickImage(false)}>
                <Text style={styles.secondaryText}>🖼️ Galeri</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <Image source={{ uri: image.uri }} style={styles.preview} />
            <View style={styles.btnRow}>
              <TouchableOpacity style={[styles.actionBtn, styles.secondaryBtn]} onPress={() => pickImage(true)}>
                <Text style={styles.secondaryText}>Yeniden Çek</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, styles.secondaryBtn]} onPress={() => pickImage(false)}>
                <Text style={styles.secondaryText}>Farklı Seç</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.primaryBtn} onPress={analyze} disabled={analyzing}>
              {analyzing ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryBtnText}>✨ Yapay Zekâ ile Analiz Et</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.tipRow}>
          <View style={styles.tipBox}>
            <Text style={styles.tipIcon}>🎯</Text>
            <Text style={styles.tipText}>Üst açıdan çekim doğruluğu artırır</Text>
          </View>
          <View style={styles.tipBox}>
            <Text style={styles.tipIcon}>⚖️</Text>
            <Text style={styles.tipText}>Sonuçta gramajı kolayca düzelt</Text>
          </View>
        </View>

        {items.length > 0 && (
          <View style={styles.card}>
            <View style={styles.resultHeader}>
              <Text style={styles.cardTitle}>{provider === 'barcode' ? 'Barkod Sonucu' : 'Analiz Sonucu'}</Text>
              <Text style={styles.totalKcal}>{Math.round(totalCalories)} kcal</Text>
            </View>

            <View style={styles.summaryPills}>
              <View style={styles.pill}>
                <Text style={[styles.pillVal, { color: colors.protein }]}>{totalProtein}g</Text>
                <Text style={styles.pillLbl}>Protein</Text>
              </View>
              <View style={styles.pill}>
                <Text style={[styles.pillVal, { color: colors.carbs }]}>{totalCarbs}g</Text>
                <Text style={styles.pillLbl}>Karb.</Text>
              </View>
              <View style={styles.pill}>
                <Text style={[styles.pillVal, { color: colors.fat }]}>{totalFat}g</Text>
                <Text style={styles.pillLbl}>Yağ</Text>
              </View>
            </View>

            {provider === 'mock' ? (
              <View style={styles.warnBox}>
                <Text style={styles.warnText}>
                  Demo modu (mock) aktif. Gerçek tanıma için backend .env dosyasına API anahtarı ekleyin.
                </Text>
              </View>
            ) : provider === 'barcode' ? (
              <Text style={styles.disclaimer}>Değerler Open Food Facts ürün kaydından alınmıştır. Porsiyonu kontrol edin.</Text>
            ) : (
              <Text style={styles.disclaimer}>
                Tahmini değerlerdir; kesin laboratuvar ölçümü değildir.
              </Text>
            )}

            <View style={styles.typeRow}>
              {MEAL_TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setMealType(t)}
                  style={[styles.chip, mealType === t && styles.chipActive]}
                >
                  <Text style={[styles.chipText, mealType === t && styles.chipTextActive]}>
                    {mealTypeLabels[t]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {items.map((item, idx) => (
              <View key={`item-${idx}`} style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <TextInput
                    style={styles.itemNameInput}
                    value={item.foodName}
                    onChangeText={(txt) => updateName(idx, txt)}
                    placeholder="Yemek adı"
                    placeholderTextColor={colors.muted}
                  />
                  <Text style={styles.itemCal}>{item.calories} kcal</Text>
                  <TouchableOpacity onPress={() => removeItem(idx)} style={styles.removeBtn}>
                    <Text style={styles.removeText}>✕</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.itemMeta}>
                  P: {item.protein}g • K: {item.carbs}g • Y: {item.fat}g • Güven: %{Math.round((item.confidence || 0.8) * 100)} • {item.source === 'database' ? 'DB' : 'AI'}
                </Text>
                <View style={styles.portionRow}>
                  <Text style={styles.portionLabel}>Porsiyon (g):</Text>
                  <TextInput
                    style={styles.portionInput}
                    keyboardType="numeric"
                    value={String(item.portionGrams)}
                    onChangeText={(val) => updatePortion(idx, val)}
                  />
                </View>
              </View>
            ))}

            <TouchableOpacity style={styles.addBtn} onPress={addManualItem}>
              <Text style={styles.addBtnText}>+ Eksik Yemek Ekle</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.primaryBtn} onPress={saveMeal} disabled={saving}>
              <Text style={styles.primaryBtnText}>{saving ? 'Kaydediliyor...' : 'Öğünü Günlüğe Kaydet'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, marginBottom: 16 },
  title: { color: colors.text, fontSize: 24, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 2 },
  aiBadge: { backgroundColor: colors.mintSurface, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  aiBadgeText: { color: colors.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  dropZone: {
    backgroundColor: colors.mintSurface, borderRadius: 22, padding: 26, alignItems: 'center',
    borderWidth: 1.5, borderColor: colors.mintBorder, borderStyle: 'dashed', marginBottom: 14,
  },
  iconCircle: {
    width: 78, height: 78, borderRadius: 39, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 1, borderColor: colors.border,
  },
  dropTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  dropSub: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 6, marginBottom: 18, lineHeight: 19 },
  btnRow: { flexDirection: 'row', gap: 10, width: '100%' },
  actionBtn: { flex: 1, backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  actionText: { color: colors.onPrimary, fontWeight: '800', fontSize: 14 },
  secondaryBtn: { backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  tipRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  tipBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.card, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border,
  },
  tipIcon: { fontSize: 16 },
  tipText: { color: colors.muted, fontSize: 11, flex: 1, lineHeight: 15 },
  card: { backgroundColor: colors.card, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 14 },
  preview: { width: '100%', height: 240, borderRadius: 14, marginBottom: 12 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 10 },
  primaryBtnText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  totalKcal: { color: colors.primary, fontSize: 20, fontWeight: '900' },
  summaryPills: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  pill: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: 12, paddingVertical: 8, alignItems: 'center' },
  pillVal: { fontSize: 15, fontWeight: '800' },
  pillLbl: { color: colors.muted, fontSize: 11, marginTop: 1 },
  warnBox: { backgroundColor: colors.warningSurface, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.warningBorder, marginBottom: 12 },
  warnText: { color: colors.warningText, fontSize: 12, lineHeight: 17 },
  disclaimer: { color: colors.muted, fontSize: 11, marginBottom: 12 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.cardAlt },
  chipActive: { backgroundColor: colors.primary },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.onPrimary },
  itemCard: { backgroundColor: colors.cardAlt, borderRadius: 12, padding: 12, marginBottom: 10 },
  itemHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemNameInput: { color: colors.text, fontWeight: '700', fontSize: 15, flex: 1, paddingVertical: 2 },
  itemCal: { color: colors.primary, fontWeight: '800', fontSize: 15 },
  removeBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  removeText: { color: colors.danger, fontSize: 15, fontWeight: '700' },
  itemMeta: { color: colors.muted, fontSize: 11, marginTop: 4 },
  portionRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
  portionLabel: { color: colors.text, fontSize: 13 },
  portionInput: {
    backgroundColor: colors.bg, color: colors.text, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 6, width: 84, textAlign: 'center', borderWidth: 1, borderColor: colors.border,
  },
  addBtn: { borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 2, marginBottom: 4 },
  addBtnText: { color: colors.accent, fontWeight: '600', fontSize: 13 },
});
