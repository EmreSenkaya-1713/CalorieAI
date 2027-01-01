import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const DEFAULT_HOST = Platform.OS === 'android' ? 'http://10.0.2.2:5050' : 'http://localhost:5050';
const webDevHost = Platform.OS === 'web' && typeof window !== 'undefined' && window.location
  ? `${window.location.protocol}//${window.location.hostname}:5050/api`
  : 'http://localhost:5050/api';
export const API_BASE_URL = Platform.OS === 'web'
  ? (process.env.EXPO_PUBLIC_WEB_API_URL || (__DEV__ ? webDevHost : '/api'))
  : (process.env.EXPO_PUBLIC_API_URL || `${DEFAULT_HOST}/api`);

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('calorieai_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
