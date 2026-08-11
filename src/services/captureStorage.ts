import { isSupabaseConfigured, supabase } from './supabase';
import { readLocalImageBytes } from '../lib/readLocalImage';

/**
 * Upload a local image to the private `captures` bucket.
 * Path: `{userId}/{captureId}.jpg`
 * Returns storage path + short-lived signed HTTPS URL for display on any device.
 */
export async function uploadCaptureToStorage(params: {
  captureId: string;
  localUri: string;
}): Promise<{ storagePath: string; signedUrl: string } | null> {
  if (!isSupabaseConfigured() || !supabase) return null;
  if (!params.localUri || params.localUri.startsWith('http')) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const bytes = await readLocalImageBytes(params.localUri);
  const storagePath = `${user.id}/${params.captureId}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from('captures')
    .upload(storagePath, bytes, {
      contentType: 'image/jpeg',
      upsert: true,
    });
  if (uploadError) throw uploadError;

  const { data: signed, error: signError } = await supabase.storage
    .from('captures')
    .createSignedUrl(storagePath, 60 * 60 * 24 * 7);
  if (signError) throw signError;
  if (!signed?.signedUrl) return null;

  return { storagePath, signedUrl: signed.signedUrl };
}

export async function signedUrlForStoragePath(storagePath: string): Promise<string | null> {
  if (!isSupabaseConfigured() || !supabase) return null;
  const { data, error } = await supabase.storage
    .from('captures')
    .createSignedUrl(storagePath, 60 * 60 * 24 * 7);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
