import React, { useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Alert } from '../services/alerts';
import { CameraView, useCameraPermissions } from 'expo-camera';
import api from '../api/client';
import { colors } from '../theme/colors';

export default function BarcodeScanner({ onProduct }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [visible, setVisible] = useState(false);
  const [camera, setCamera] = useState(false);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const locked = useRef(false);

  function close() {
    setCamera(false);
    setVisible(false);
    setCode('');
    locked.current = false;
  }

  async function openCamera() {
    try {
      const result = permission?.granted ? permission : await requestPermission();
      if (!result.granted) {
        Alert.alert('İzin gerekli', 'Kamera izni verin veya barkodu elle girin.');
        return;
      }
      locked.current = false;
      setCamera(true);
    } catch {
      Alert.alert('Kamera açılamadı', 'Barkodu elle girebilirsiniz.');
    }
  }

  async function lookup(raw) {
    const value = raw.trim();
    if (!/^\d{8,14}$/.test(value)) {
      Alert.alert('Geçersiz barkod', '8–14 haneli barkod numarasını girin.');
      return;
    }
    if (locked.current) return;
    locked.current = true;
    setCamera(false);
    setLoading(true);
    setCode(value);
    try {
      const { data } = await api.get(`/foods/barcode/${value}`);
      onProduct(data.food);
      close();
    } catch (err) {
      Alert.alert('Ürün bulunamadı', err.response?.data?.error || 'Ürün sorgulanamadı. Tekrar deneyin.');
    } finally {
      locked.current = false;
      setLoading(false);
    }
  }

  return (
    <>
      <TouchableOpacity style={styles.entry} onPress={() => setVisible(true)}>
        <Text style={styles.entryText}>Barkod ile ürün ekle</Text>
        <Text style={styles.sub}>Open Food Facts · Paketli ürünler</Text>
      </TouchableOpacity>
      <Modal visible={visible} animationType="slide" transparent onRequestClose={() => { if (!loading) close(); }}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.title}>Ürün barkodu</Text>
            {camera ? (
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
                onBarcodeScanned={({ data }) => { if (!locked.current) lookup(data); }}
              />
            ) : (
              <TouchableOpacity style={styles.button} onPress={openCamera} disabled={loading}>
                <Text style={styles.buttonText}>Kamerayı aç</Text>
              </TouchableOpacity>
            )}
            <Text style={styles.sub}>Ya da barkod numarasını girin.</Text>
            <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={14} placeholder="869..." placeholderTextColor={colors.muted} editable={!loading} />
            <TouchableOpacity style={styles.button} onPress={() => lookup(code)} disabled={loading}>
              {loading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>Ürünü bul</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.close} onPress={close} disabled={loading}>
              <Text style={styles.sub}>Kapat</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  entry: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 14 },
  entryText: { color: colors.primary, fontWeight: '800', fontSize: 15 },
  sub: { color: colors.muted, fontSize: 12, marginTop: 4 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 32, gap: 10 },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  camera: { height: 220, borderRadius: 12, overflow: 'hidden' },
  input: { backgroundColor: colors.cardAlt, color: colors.text, borderRadius: 10, padding: 12 },
  button: { backgroundColor: colors.primary, borderRadius: 10, padding: 12, alignItems: 'center' },
  buttonText: { color: colors.onPrimary, fontWeight: '800' },
  close: { alignItems: 'center', padding: 8 },
});
