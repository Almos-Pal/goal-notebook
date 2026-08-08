import { isSupabaseConfigured, supabase } from './supabase';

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

  const response = await fetch(params.localUri);
  const blob = await response.blob();
  const storagePath = `${user.id}/${params.captureId}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from('captures')
    .upload(storagePath, blob, {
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
