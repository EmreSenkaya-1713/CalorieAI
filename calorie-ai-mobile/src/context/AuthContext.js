import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../api/client';
import { setRemindersEnabled, restoreReminders } from '../services/notifications';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.Id) restoreReminders().catch(() => {});
  }, [user?.Id]);

  useEffect(() => {
    (async () => {
      try {
        const token = await AsyncStorage.getItem('calorieai_token');
        if (token) {
          const { data } = await api.get('/auth/me');
          setUser(data.user);
        }
      } catch {
        await AsyncStorage.removeItem('calorieai_token');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    await AsyncStorage.setItem('calorieai_token', data.token);
    setUser(data.user);
  }

  async function register(fullName, email, password, dailyCalories = 2000) {
    const { data } = await api.post('/auth/register', {
      fullName,
      email,
      password,
      dailyCalories: Number(dailyCalories) || 2000,
    });
    await AsyncStorage.setItem('calorieai_token', data.token);
    setUser(data.user);
  }

  async function logout() {
    try {
      await setRemindersEnabled(false);
    } catch {
      // Oturum kapatma, bildirim izni hatasından etkilenmez.
    }
    await AsyncStorage.removeItem('calorieai_token');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
