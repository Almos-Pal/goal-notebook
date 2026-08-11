import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { getSession, onAuthStateChange, signInWithGoogle, signOut } from '../services/auth';
import {
  mergeCaptureMaps,
  plansForSync,
  pullCloudState,
  pushLocalStateToCloud,
  transfersForSync,
} from '../services/cloudSync';
import { registerAndSaveExpoPushToken } from '../services/pushToken';
import { isSupabaseConfigured } from '../services/supabase';
import { bumpWidgets, useAppStore } from '../store';

type AuthStore = {
  ready: boolean;
  configured: boolean;
  session: Session | null;
  user: User | null;
  syncing: boolean;
  lastSyncError: string | null;
  pushToken: string | null;
  init: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncNow: () => Promise<void>;
  registerPush: () => Promise<void>;
};

let unsubAuth: (() => void) | null = null;

export const useAuthStore = create<AuthStore>((set, get) => ({
  ready: false,
  configured: isSupabaseConfigured(),
  session: null,
  user: null,
  syncing: false,
  lastSyncError: null,
  pushToken: null,

  init: async () => {
    set({ configured: isSupabaseConfigured() });
    if (!isSupabaseConfigured()) {
      set({ ready: true, session: null, user: null });
      return;
    }
    const session = await getSession();
    set({
      ready: true,
      session,
      user: session?.user ?? null,
    });
    unsubAuth?.();
    unsubAuth = onAuthStateChange((next) => {
      set({ session: next, user: next?.user ?? null });
      if (next) {
        void get()
          .registerPush()
          .catch(() => undefined);
      }
    });
    if (session) {
      try {
        await get().syncNow();
        await get().registerPush();
      } catch {
        /* non-fatal on boot */
      }
    }
  },

  signInGoogle: async () => {
    set({ lastSyncError: null });
    const session = await signInWithGoogle();
    set({ session, user: session.user });
    try {
      await get().syncNow();
      await get().registerPush();
    } catch {
      // Signed in; sync can be retried from Settings.
    }
  },

  signOutUser: async () => {
    await signOut();
    set({ session: null, user: null, lastSyncError: null, pushToken: null });
  },

  registerPush: async () => {
    if (!isSupabaseConfigured() || !get().session) return;
    try {
      const token = await registerAndSaveExpoPushToken();
      if (!token) {
        set({
          lastSyncError:
            'No push token (permission denied, or this build has no Push capability).',
        });
        return;
      }
      set({ pushToken: token, lastSyncError: null });
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      const msg = /aps-environment|push notification|capability/i.test(raw)
        ? 'Remote push needs a paid Apple Developer account (Push Notifications). Personal Team builds only support local reminders. Use Expo Go to test cloud push, or enroll in the paid program and rebuild.'
        : raw || 'Push token failed';
      set({ lastSyncError: msg });
    }
  },

  syncNow: async () => {
    if (!isSupabaseConfigured() || !get().session) return;
    set({ syncing: true, lastSyncError: null });
    try {
      // Push local first so Plan wording edits land in the cloud before pull.
      const before = useAppStore.getState();
      const uploadedCaptures = await pushLocalStateToCloud({
        settings: before.settings,
        plans: before.plans,
        captures: before.captures,
        transfers: before.transfers,
      });
      if (uploadedCaptures) {
        useAppStore.setState({ captures: uploadedCaptures });
      }

      const remote = await pullCloudState();
      const local = useAppStore.getState();

      if (remote) {
        const mergedPlans = plansForSync(local.plans, remote.plans);
        const mergedCaptures = mergeCaptureMaps(local.captures, remote.captures);
        const syncedTransfers = transfersForSync(local.transfers, remote.transfers);
        useAppStore.setState({
          settings: {
            ...remote.settings,
            visionApiKey: local.settings.visionApiKey,
            // Local-only; not stored in cloud yet
            midnightReminder: local.settings.midnightReminder ?? true,
          },
          plans: mergedPlans,
          captures: mergedCaptures,
          transfers: syncedTransfers,
        });
        bumpWidgets();
      } else {
        bumpWidgets();
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Sync failed';
      set({ lastSyncError: msg });
      throw e;
    } finally {
      set({ syncing: false });
    }
  },
}));
