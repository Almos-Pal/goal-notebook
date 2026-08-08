import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import type { Session, User } from '@supabase/supabase-js';
import { parseAuthParams, redactAuthUrl } from './authParams';
import { isSupabaseConfigured, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

const NATIVE_SCHEME = 'goalnotebook';
/** Must match Supabase Redirect URLs and Android intent-filter host/path. */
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
 * Expo Go → HTTPS Vercel helper.
 * Native iOS/Android → custom scheme (Android Custom Tabs break on HTTPS→JS→app hops).
 */
export function getAuthRedirectUrl(): string {
  if (isExpoGo()) return httpsAuthCallback();
  return NATIVE_CALLBACK;
}

/** URL prefix that closes the auth browser session. */
function authSessionReturnUrl(): string {
  if (isExpoGo()) return httpsAuthCallback();
  return NATIVE_CALLBACK;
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
    `No session in redirect.\nReceived: ${redactAuthUrl(url)}\n` +
      `Supabase redirectTo: ${getAuthRedirectUrl()}\n` +
      `Add exactly this Redirect URL in Supabase: ${NATIVE_CALLBACK}`,
  );
}

let signInInFlight = false;

/** Handle deep link / auth session URL. */
export async function handleAuthCallbackUrl(url: string): Promise<Session | null> {
  if (!url.includes('auth/callback') && !url.includes('access_token') && !url.includes('code=')) {
    return null;
  }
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
    if (Platform.OS === 'android') {
      try {
        await WebBrowser.warmUpAsync();
      } catch {
        /* optional */
      }
    }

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
          // dismissAuthSession/dismissBrowser are iOS/web-only; Android Custom Tabs
          // have no dismiss API and calling them throws UnavailabilityError.
          if (Platform.OS !== 'android') {
            try {
              WebBrowser.dismissAuthSession();
            } catch {
              /* optional */
            }
          }
          void sessionFromUrl(url).then(resolve, reject);
        });
        linkCleanup.fn = () => sub.remove();
      });

      const browserResult = await (async (): Promise<Session | null> => {
        const result = await WebBrowser.openAuthSessionAsync(data.url, returnUrl, {
          // Helps Android Chrome Custom Tabs complete the handoff.
          showInRecents: true,
          preferEphemeralSession: false,
          createTask: false,
        });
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
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);
      if (late) return late;

      throw new Error(
        `Sign-in did not return to the app.\n\n` +
          `Redirect: ${redirectTo}\n` +
          `In Supabase → Authentication → URL Configuration → Redirect URLs add:\n` +
          `• ${NATIVE_CALLBACK}\n` +
          (isExpoGo() ? `• ${httpsAuthCallback()}` : `• ${httpsAuthCallback()} (Expo Go)`),
      );
    } finally {
      linkCleanup.fn?.();
      if (Platform.OS === 'android') {
        try {
          await WebBrowser.coolDownAsync();
        } catch {
          /* optional */
        }
      }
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
