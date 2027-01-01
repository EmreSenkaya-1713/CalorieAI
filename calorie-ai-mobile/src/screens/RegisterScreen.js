import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Alert } from '../services/alerts';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dailyCalories, setDailyCalories] = useState('2000');
  const [busy, setBusy] = useState(false);

  async function handleRegister() {
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      return Alert.alert('Eksik Bilgi', 'Ad, geçerli e-posta ve en az 6 karakterli şifre girin.');
    }
    setBusy(true);
    try {
      await register(fullName.trim(), email.trim(), password, dailyCalories);
    } catch (err) {
      Alert.alert('Kayıt Başarısız', err.response?.data?.error || 'Kayıt sırasında hata oluştu.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.title}>Hesap Oluştur</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder="Ad Soyad"
          placeholderTextColor={colors.muted}
          value={fullName}
          onChangeText={setFullName}
        />
        <TextInput
          style={styles.input}
          placeholder="E-posta"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Şifre (min 6 karakter)"
          placeholderTextColor={colors.muted}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <TextInput
          style={styles.input}
          placeholder="Günlük Kalori Hedefi (örn. 2000)"
          placeholderTextColor={colors.muted}
          keyboardType="numeric"
          value={dailyCalories}
          onChangeText={setDailyCalories}
        />
        <TouchableOpacity style={styles.btn} onPress={handleRegister} disabled={busy}>
          <Text style={styles.btnText}>{busy ? 'Oluşturuluyor...' : 'Kayıt Ol'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.link}>
          <Text style={styles.linkText}>Zaten hesabın var mı? Giriş Yap</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', textAlign: 'center', marginBottom: 20 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: colors.border },
  input: {
    backgroundColor: colors.cardAlt, color: colors.text, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12, fontSize: 15,
  },
  btn: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  btnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  link: { marginTop: 16, alignItems: 'center' },
  linkText: { color: colors.accent, fontSize: 14 },
});
