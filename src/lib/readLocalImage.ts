import * as FileSystem from 'expo-file-system/legacy';

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Read a local file:// (or ph:// after picker) image into bytes for Supabase Storage.
 * Avoids React Native's empty `fetch(uri).blob()` uploads.
 */
export async function readLocalImageBytes(localUri: string): Promise<ArrayBuffer> {
  const base64 = await FileSystem.readAsStringAsync(localUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  if (!base64) throw new Error('Could not read image file.');
  const bytes = base64ToArrayBuffer(base64);
  if (bytes.byteLength === 0) throw new Error('Image file is empty.');
  return bytes;
}
