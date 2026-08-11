import { isSupabaseConfigured, supabase } from './supabase';
import { readLocalImageBytes } from '../lib/readLocalImage';

const AVATAR_BUCKET = 'avatars';

/** Public HTTPS URL for a stored avatar path, or null. */
export function publicAvatarUrl(
  avatarPath: string | null | undefined,
  cacheBust?: number | string | null,
): string | null {
  if (!avatarPath) return null;
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  if (!base) return null;
  const url = `${base}/storage/v1/object/public/${AVATAR_BUCKET}/${avatarPath}`;
  if (cacheBust == null || cacheBust === '') return url;
  return `${url}?t=${encodeURIComponent(String(cacheBust))}`;
}

/**
 * Upload a square-ish avatar into the public `avatars` bucket.
 * Path: `{userId}/avatar.jpg` — upserts and writes `profiles.avatar_path`.
 */
export async function uploadAvatarFromUri(
  localUri: string,
): Promise<{ avatarPath: string; publicUrl: string }> {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  if (!localUri || localUri.startsWith('http')) {
    throw new Error('Pick a local photo first.');
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to set an avatar.');

  const bytes = await readLocalImageBytes(localUri);
  const avatarPath = `${user.id}/avatar.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(avatarPath, bytes, {
      contentType: 'image/jpeg',
      upsert: true,
    });
  if (uploadError) throw uploadError;

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ avatar_path: avatarPath, updated_at: new Date().toISOString() })
    .eq('id', user.id);
  if (profileError) throw profileError;

  const publicUrl = publicAvatarUrl(avatarPath, Date.now());
  if (!publicUrl) throw new Error('Could not build avatar URL.');
  return { avatarPath, publicUrl };
}

export async function clearAvatar(): Promise<void> {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in to clear an avatar.');

  const avatarPath = `${user.id}/avatar.jpg`;
  await supabase.storage.from(AVATAR_BUCKET).remove([avatarPath]);
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_path: null, updated_at: new Date().toISOString() })
    .eq('id', user.id);
  if (error) throw error;
}
