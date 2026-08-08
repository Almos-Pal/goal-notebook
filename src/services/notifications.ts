import * as Notifications from 'expo-notifications';
import { DateTime } from 'luxon';
import { Platform } from 'react-native';
import { TIMEZONE } from '../domain/constants';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const REMINDER_PREFIX = 'gn-reminder-';
const MIDNIGHT_PREFIX = 'gn-midnight-';
const LOOKAHEAD_DAYS = 14;

export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function ensureAndroidChannel(id: string, name: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(id, {
    name,
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export async function notifyDryRunEnforcement(params: {
  date: string;
  missedCount: number;
  totalHuf: number;
}): Promise<void> {
  const ok = await ensureNotificationPermission();
  if (!ok) return;

  await ensureAndroidChannel('enforcement', 'Enforcement');

  const clear = params.missedCount === 0;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: clear ? '🎉 Goal Notebook · perfect day' : '📒 Goal Notebook · day closed',
      body: clear
        ? `Hurray! All 6 done — 0 Ft to Persely today 🙌`
        : `💸 ${params.missedCount} goal${params.missedCount === 1 ? '' : 's'} · send ${params.totalHuf} Ft to OTP Persely`,
      sound: true,
      ...(Platform.OS === 'android' ? { channelId: 'enforcement' } : {}),
    },
    trigger: null,
  });
}

export async function cancelEveningReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(REMINDER_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

export async function cancelMidnightReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(MIDNIGHT_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

function nextOccurrences(hour: number, minute: number, count: number): DateTime[] {
  const now = DateTime.now().setZone(TIMEZONE);
  let start = now.set({ hour, minute, second: 0, millisecond: 0 });
  if (start <= now) start = start.plus({ days: 1 });
  return Array.from({ length: count }, (_, i) => start.plus({ days: i }));
}

async function scheduleSeries(params: {
  kind: '17' | '20';
  hour: number;
  minute: number;
  title: string;
  body: string;
}): Promise<void> {
  const times = nextOccurrences(params.hour, params.minute, LOOKAHEAD_DAYS);
  for (const when of times) {
    const day = when.toISODate();
    if (!day) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `${REMINDER_PREFIX}${params.kind}-${day}`,
      content: {
        title: params.title,
        body: params.body,
        sound: true,
        ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: when.toJSDate(),
      },
    });
  }
}

/**
 * Cancel and (if enabled) reschedule daily 17:00 + 20:00 Europe/Budapest reminders.
 * Returns false when permission was denied while trying to enable.
 */
export async function syncEveningReminders(enabled: boolean): Promise<boolean> {
  await cancelEveningReminders();
  if (!enabled) return true;

  const ok = await ensureNotificationPermission();
  if (!ok) return false;

  await ensureAndroidChannel('reminders', 'Evening reminders');

  await scheduleSeries({
    kind: '17',
    hour: 17,
    minute: 0,
    title: 'Finish today’s goals',
    body: 'Check off what’s done and upload proof before midnight.',
  });
  await scheduleSeries({
    kind: '20',
    hour: 20,
    minute: 0,
    title: 'Write tomorrow’s six',
    body: 'Open Plan and lock in tomorrow’s notebook list.',
  });
  return true;
}

/**
 * Local 00:00 Europe/Budapest reminders (no remote Push / aps-environment).
 * Exact Ft amount is computed when the app opens / you tap the notification.
 */
export async function syncMidnightReminders(enabled: boolean): Promise<boolean> {
  await cancelMidnightReminders();
  if (!enabled) return true;

  const ok = await ensureNotificationPermission();
  if (!ok) return false;

  await ensureAndroidChannel('midnight', 'Midnight day close');

  const times = nextOccurrences(0, 0, LOOKAHEAD_DAYS);
  for (const when of times) {
    const day = when.toISODate();
    if (!day) continue;
    // Notification fires at the start of `day`; it closes the previous calendar day.
    const closedDay = when.minus({ days: 1 }).toISODate() ?? day;
    await Notifications.scheduleNotificationAsync({
      identifier: `${MIDNIGHT_PREFIX}${day}`,
      content: {
        title: '📒 Goal Notebook · midnight',
        body: 'Day closed. Open the app for your Persely total (exact Ft).',
        sound: true,
        data: { kind: 'midnight', closedDay },
        ...(Platform.OS === 'android' ? { channelId: 'midnight' } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: when.toJSDate(),
      },
    });
  }
  return true;
}

async function fireImmediate(params: {
  channelId: string;
  title: string;
  body: string;
}): Promise<void> {
  await ensureAndroidChannel(params.channelId, params.channelId);
  await Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: true,
      ...(Platform.OS === 'android' ? { channelId: params.channelId } : {}),
    },
    trigger: null,
  });
}

/** Debug: immediately show every notification type the app can send. */
export async function debugFireAllNotifications(stakeHuf: number): Promise<boolean> {
  const ok = await ensureNotificationPermission();
  if (!ok) return false;

  await ensureAndroidChannel('enforcement', 'Enforcement');
  await ensureAndroidChannel('reminders', 'Evening reminders');

  const samples = [
    {
      channelId: 'reminders',
      title: 'Finish today’s goals',
      body: 'Check off what’s done and upload proof before midnight.',
    },
    {
      channelId: 'reminders',
      title: 'Write tomorrow’s six',
      body: 'Open Plan and lock in tomorrow’s notebook list.',
    },
    {
      channelId: 'midnight',
      title: '📒 Goal Notebook · midnight',
      body: 'Day closed. Open the app for your Persely total (exact Ft).',
    },
    {
      channelId: 'enforcement',
      title: '🎉 Goal Notebook · perfect day',
      body: 'Hurray! All 6 done — 0 Ft to Persely today 🙌',
    },
    {
      channelId: 'enforcement',
      title: '📒 Goal Notebook · day closed',
      body: `💸 2 goals · send ${stakeHuf * 2} Ft to OTP Persely`,
    },
  ];

  for (const sample of samples) {
    await fireImmediate(sample);
    // Stagger so iOS shows each banner instead of collapsing them.
    await new Promise((r) => setTimeout(r, 800));
  }
  return true;
}
