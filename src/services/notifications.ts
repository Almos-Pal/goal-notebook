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
  if (current.ios?.status === Notifications.IosAuthorizationStatus.DENIED) {
    return false;
  }
  const asked = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });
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
  attachments?: Notifications.NotificationContentAttachmentIos[];
  data?: Record<string, unknown>;
  delaySeconds?: number;
}): Promise<void> {
  await ensureAndroidChannel(params.channelId, params.channelId);
  const delay = Math.max(1, Math.round(params.delaySeconds ?? 1));
  const content: Notifications.NotificationContentInput = {
    title: params.title,
    body: params.body,
    sound: true,
    data: params.data,
    ...(Platform.OS === 'android' ? { channelId: params.channelId } : {}),
  };

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        ...content,
        ...(params.attachments?.length ? { attachments: params.attachments } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: delay,
      },
    });
  } catch {
    // Invalid attachment (or other content issue) — retry plain text so the sample still fires.
    await Notifications.scheduleNotificationAsync({
      content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: delay,
      },
    });
  }
}

/** Title = friend name; body is motivational (no “poke” wording). */
export function friendNudgeCopy(fromName: string): { title: string; body: string } {
  const name = fromName.trim() || 'A friend';
  return {
    title: name,
    body: 'Keep going — finish today’s six. You’ve got this.',
  };
}

async function downloadAvatarAttachment(
  avatarUrl: string | null | undefined,
): Promise<Notifications.NotificationContentAttachmentIos[] | undefined> {
  const FileSystem = await import('expo-file-system/legacy');
  const dest = `${FileSystem.cacheDirectory}friend-nudge-${Date.now()}.jpg`;

  const tryRemote = async (): Promise<string | null> => {
    if (!avatarUrl) return null;
    try {
      const withBust = avatarUrl.includes('?')
        ? `${avatarUrl}&t=${Date.now()}`
        : `${avatarUrl}?t=${Date.now()}`;
      const result = await FileSystem.downloadAsync(withBust, dest);
      if (result.status !== 200) return null;
      const info = await FileSystem.getInfoAsync(result.uri);
      if (!info.exists || !('size' in info) || !info.size || info.size < 64) return null;
      return result.uri;
    } catch {
      return null;
    }
  };

  const tryBundled = async (): Promise<string | null> => {
    try {
      const { Asset } = await import('expo-asset');
      // Fallback so the friend nudge always has a visible thumbnail in debug.
      const asset = Asset.fromModule(require('../../assets/icon.png'));
      await asset.downloadAsync();
      if (!asset.localUri) return null;
      const bundledDest = `${FileSystem.cacheDirectory}friend-nudge-bundled.png`;
      await FileSystem.copyAsync({ from: asset.localUri, to: bundledDest });
      return bundledDest;
    } catch {
      return null;
    }
  };

  const uri = (await tryRemote()) ?? (await tryBundled());
  if (!uri) return undefined;

  const isPng = uri.toLowerCase().endsWith('.png');
  return [
    {
      identifier: 'friend-avatar',
      url: uri,
      type: isPng ? 'image/png' : 'image/jpeg',
      typeHint: isPng ? 'public.png' : 'public.jpeg',
      hideThumbnail: false,
    },
  ];
}

/** Debug: schedule every notification type a second apart so banners aren’t collapsed. */
export async function debugFireAllNotifications(
  stakeHuf: number,
  opts?: { friendName?: string; friendAvatarUrl?: string | null },
): Promise<boolean> {
  const ok = await ensureNotificationPermission();
  if (!ok) return false;

  await ensureAndroidChannel('enforcement', 'Enforcement');
  await ensureAndroidChannel('reminders', 'Evening reminders');
  await ensureAndroidChannel('friends', 'Friends');
  await ensureAndroidChannel('midnight', 'Midnight');

  const nudge = friendNudgeCopy(opts?.friendName ?? 'test-bot');
  const nudgeAttachments = await downloadAvatarAttachment(opts?.friendAvatarUrl);

  const samples: {
    channelId: string;
    title: string;
    body: string;
    attachments?: Notifications.NotificationContentAttachmentIos[];
    data?: Record<string, unknown>;
  }[] = [
    {
      channelId: 'friends',
      title: nudge.title,
      body: nudge.body,
      attachments: nudgeAttachments,
      data: { kind: 'friend_poke', avatar_url: opts?.friendAvatarUrl ?? undefined },
    },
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

  let fired = 0;
  for (let i = 0; i < samples.length; i += 1) {
    try {
      await fireImmediate({ ...samples[i], delaySeconds: 1 + i });
      fired += 1;
    } catch {
      /* keep going so one bad sample doesn’t kill the rest */
    }
  }
  return fired > 0;
}

