import AsyncStorage from '@react-native-async-storage/async-storage';

const PREF_KEY = 'calorieai_reminders_enabled';
const schedules = [
  { hour: 9, minute: 0, title: 'Günaydın', body: 'Kahvaltını kaydetmeyi unutma.' },
  { hour: 13, minute: 0, title: 'Öğle öğünü', body: 'Öğle yemeğini günlüğüne eklemeyi unutma.' },
  { hour: 19, minute: 30, title: 'Akşam öğünü', body: 'Akşam öğününü eklemeyi unutma.' },
];
const timers = new Set();

function clearReminders() {
  for (const timer of timers) clearTimeout(timer);
  timers.clear();
}

function scheduleReminders() {
  clearReminders();
  for (const item of schedules) {
    const schedule = () => {
      const now = new Date();
      const next = new Date(now);
      next.setHours(item.hour, item.minute, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (Notification.permission === 'granted') {
          try { new Notification(item.title, { body: item.body }); } catch {}
        }
        schedule();
      }, next.getTime() - now.getTime());
      timers.add(timer);
    };
    schedule();
  }
}

export async function getRemindersEnabled() {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted' &&
    (await AsyncStorage.getItem(PREF_KEY)) === 'true';
}

export async function restoreReminders() {
  if (await getRemindersEnabled()) scheduleReminders();
}

export async function setRemindersEnabled(enabled) {
  if (!enabled) {
    clearReminders();
    await AsyncStorage.setItem(PREF_KEY, 'false');
    return true;
  }
  if (typeof Notification === 'undefined') return false;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  await AsyncStorage.setItem(PREF_KEY, 'true');
  scheduleReminders();
  return true;
}
