/** Parse OAuth params from custom-scheme or https callback URLs. */
export function parseAuthParams(url: string): {
  code?: string;
  access_token?: string;
  refresh_token?: string;
  error?: string;
  error_description?: string;
} {
  const out: Record<string, string> = {};

  const qIndex = url.indexOf('?');
  const hIndex = url.indexOf('#');
  let query = '';
  let hash = '';

  if (qIndex >= 0) {
    query = url.slice(qIndex + 1, hIndex >= 0 && hIndex > qIndex ? hIndex : undefined);
  }
  if (hIndex >= 0) {
    hash = url.slice(hIndex + 1);
  }

  for (const part of [query, hash]) {
    if (!part) continue;
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const key = decodeURIComponent(eq >= 0 ? pair.slice(0, eq) : pair);
      const value = decodeURIComponent(eq >= 0 ? pair.slice(eq + 1) : '');
      if (key) out[key] = value;
    }
  }

  return out;
}

export function redactAuthUrl(url: string): string {
  return url
    .replace(/([?&#](?:access_token|refresh_token|code)=)[^&]+/gi, '$1…')
    .slice(0, 220);
}
