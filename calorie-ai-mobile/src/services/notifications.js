import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const PREF_KEY = 'calorieai_reminders_enabled';
const PREFIX = 'calorieai-meal-';

export async function restoreReminders() {}

if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getRemindersEnabled() {
  if (Platform.OS === 'web') return false;
  const enabled = await AsyncStorage.getItem(PREF_KEY);
  if (enabled !== 'true') return false;
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted;
}

async function cancelMealReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter((n) => n.identifier.startsWith(PREFIX))
    .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

export async function setRemindersEnabled(enabled) {
  if (Platform.OS === 'web') return !enabled;
  if (!enabled) {
    await cancelMealReminders();
    await AsyncStorage.setItem(PREF_KEY, 'false');
    return true;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('meal-reminders', {
      name: 'Öğün hatırlatmaları',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    await AsyncStorage.setItem(PREF_KEY, 'false');
    return false;
  }

  await cancelMealReminders();
  const schedules = [
    { hour: 9, minute: 0, title: 'Günaydın', body: 'Kahvaltını kaydetmeyi unutma.' },
    { hour: 13, minute: 0, title: 'Öğle öğünü', body: 'Öğle yemeğini günlüğüne eklemeyi unutma.' },
    { hour: 19, minute: 30, title: 'Akşam öğünü', body: 'Akşam öğününü eklemeyi unutma.' },
  ];
  try {
    for (const [index, schedule] of schedules.entries()) {
      await Notifications.scheduleNotificationAsync({
        identifier: PREFIX + index,
        content: { title: schedule.title, body: schedule.body, sound: 'default' },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: schedule.hour,
          minute: schedule.minute,
          ...(Platform.OS === 'android' ? { channelId: 'meal-reminders' } : {}),
        },
      });
    }
    await AsyncStorage.setItem(PREF_KEY, 'true');
    return true;
  } catch (error) {
    await cancelMealReminders();
    await AsyncStorage.setItem(PREF_KEY, 'false');
    throw error;
  }
}
