import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { ensureNotificationPermission } from './notifications';
import { isSupabaseConfigured, supabase } from './supabase';

/** Register for Expo push and store token on `profiles.expo_push_token`. */
export async function registerAndSaveExpoPushToken(): Promise<string | null> {
  if (!isSupabaseConfigured() || !supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const ok = await ensureNotificationPermission();
  if (!ok) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('enforcement', {
      name: 'Enforcement',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const projectId =
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;

  const tokenResult = projectId
    ? await Notifications.getExpoPushTokenAsync({ projectId })
    : await Notifications.getExpoPushTokenAsync();

  const token = tokenResult.data;
  if (!token) return null;

  const { error } = await supabase
    .from('profiles')
    .update({
      expo_push_token: token,
      push_updated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id);

  if (error) throw error;
  return token;
}
