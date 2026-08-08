import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

const NATIVE_SCHEME = 'goalnotebook';
const NATIVE_CALLBACK = `${NATIVE_SCHEME}://auth/callback`;
const HTTPS_CALLBACK_DEFAULT = 'https://goal-notebook-auth.vercel.app/auth/callback';

export type AuthState = {
  configured: boolean;
  session: Session | null;
  user: User | null;
};

function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}

function httpsAuthCallback(): string {
  const https = process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL?.trim();
  if (https && https.startsWith('https://')) {
    return https.replace(/\/$/, '');
  }
  return HTTPS_CALLBACK_DEFAULT;
}

/**
 * Supabase OAuth `redirectTo` — always HTTPS helper so Google/Supabase keep query params.
 * The Vercel page then deep-links into the app with the same ?code= / #tokens.
 */
export function getAuthRedirectUrl(): string {
  // HTTPS for Supabase (keeps ?code=). Native return is matched via goalnotebook:// below.
  return httpsAuthCallback();
}

/** What ASWebAuthenticationSession should watch for to close the sheet. */
function authSessionReturnUrl(): string {
  if (isExpoGo()) {
    return httpsAuthCallback();
  }
  return `${NATIVE_SCHEME}://`;
}

export function getNativeCallbackUrl(): string {
  return NATIVE_CALLBACK;
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthStateChange(callback: (session: Session | null) => void): () => void {
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return () => data.subscription.unsubscribe();
}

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

function redactUrl(url: string): string {
  return url
    .replace(/([?&#](?:access_token|refresh_token|code)=)[^&]+/gi, '$1…')
    .slice(0, 220);
}

async function createSessionFromUrl(url: string): Promise<Session | null> {
  if (!supabase) return null;
  const params = parseAuthParams(url);

  if (params.error) {
    throw new Error(params.error_description || params.error);
  }

  if (params.code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
    return data.session;
  }

  if (params.access_token) {
    const { data, error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token ?? '',
    });
    if (error) throw error;
    return data.session;
  }

  throw new Error(
    `No session in redirect.\nReceived: ${redactUrl(url)}\n` +
      `Supabase redirectTo: ${getAuthRedirectUrl()}\n` +
      `Native deep link should be: ${NATIVE_CALLBACK}?code=…\n` +
      `Confirm Redirect URLs include both the HTTPS callback and ${NATIVE_CALLBACK}.`,
  );
}

/** Handle deep link / auth session URL (Vercel page → app, or WebBrowser result). */
let signInInFlight = false;

export async function handleAuthCallbackUrl(url: string): Promise<Session | null> {
  if (!url.includes('auth/callback') && !url.includes('access_token') && !url.includes('code=')) {
    return null;
  }
  // Avoid racing with signInWithGoogle on the same one-time code.
  if (signInInFlight) return null;
  return createSessionFromUrl(url);
}

/**
 * Opens Google via Supabase OAuth (browser), then restores session from redirect.
 */
export async function signInWithGoogle(): Promise<Session> {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error(
      'Supabase is not configured. Copy .env.example to .env and follow docs/SETUP-AUTH.md.',
    );
  }
  if (signInInFlight) {
    throw new Error('Sign-in already in progress');
  }
  signInInFlight = true;

  const redirectTo = getAuthRedirectUrl();
  const returnUrl = authSessionReturnUrl();

  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
    if (!data.url) throw new Error('No OAuth URL returned from Supabase');

    let settled = false;
    const linkCleanup = { fn: null as null | (() => void) };

    const sessionFromUrl = async (url: string): Promise<Session> => {
      const session = await createSessionFromUrl(url);
      if (!session) throw new Error('Could not create session from Google redirect');
      return session;
    };

    try {
      const linkPromise = new Promise<Session>((resolve, reject) => {
        const sub = Linking.addEventListener('url', ({ url }) => {
          if (settled) return;
          if (!url.includes('auth/callback') && !url.includes('code=')) return;
          settled = true;
          void WebBrowser.dismissAuthSession();
          void sessionFromUrl(url).then(resolve, reject);
        });
        linkCleanup.fn = () => sub.remove();
      });

      const browserResult = await (async (): Promise<Session | null> => {
        const result = await WebBrowser.openAuthSessionAsync(data.url, returnUrl);
        if (settled) return null;
        if (result.type === 'success' && result.url) {
          settled = true;
          return sessionFromUrl(result.url);
        }
        return null;
      })();

      if (browserResult) return browserResult;
      if (settled) return linkPromise;

      const late = await Promise.race([
        linkPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (late) return late;

      throw new Error(
        `Sign-in did not return to the app.\n\n` +
          `Supabase redirectTo: ${redirectTo}\n` +
          `Auth session watches: ${returnUrl}\n\n` +
          `Redirect URLs must include:\n` +
          `• ${redirectTo}\n` +
          `• ${NATIVE_CALLBACK}`,
      );
    } finally {
      linkCleanup.fn?.();
    }
  } finally {
    signInInFlight = false;
  }
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
