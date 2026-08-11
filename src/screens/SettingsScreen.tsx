import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Body, BrandMark, Field, GhostButton, PrimaryButton, Screen, Title } from '../components/ui';
import { SINK_LABEL, STAKE_HUF, TIMEZONE } from '../domain/constants';
import type { VisionProvider } from '../domain/types';
import { pickAvatarPhoto } from '../lib/photos';
import { clearAvatar, publicAvatarUrl, uploadAvatarFromUri } from '../services/avatar';
import { fetchMyFriendProfile, listFriends } from '../services/friends';
import { syncEveningReminders, syncMidnightReminders, debugFireAllNotifications } from '../services/notifications';
import { getAuthRedirectUrl } from '../services/auth';
import { useAppStore } from '../store';
import { useAuthStore } from '../store/authStore';
import { colors, spacing } from '../theme';

function ToggleRow({
  label,
  value,
  onPress,
  danger,
}: {
  label: string;
  value: boolean;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <View style={[styles.pill, value && (danger ? styles.pillDanger : styles.pillOn)]}>
        <Text style={styles.pillText}>{value ? 'ON' : 'OFF'}</Text>
      </View>
    </Pressable>
  );
}

function ProviderChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipOn]}>
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function SettingsScreen() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const seedTodayTestPlan = useAppStore((s) => s.seedTodayTestPlan);
  const authConfigured = useAuthStore((s) => s.configured);
  const authUser = useAuthStore((s) => s.user);
  const authSyncing = useAuthStore((s) => s.syncing);
  const lastSyncError = useAuthStore((s) => s.lastSyncError);
  const signInGoogle = useAuthStore((s) => s.signInGoogle);
  const signOutUser = useAuthStore((s) => s.signOutUser);
  const syncNow = useAuthStore((s) => s.syncNow);
  const pushToken = useAuthStore((s) => s.pushToken);
  const registerPush = useAuthStore((s) => s.registerPush);
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  useEffect(() => {
    if (!authUser) {
      setAvatarPath(null);
      setAvatarUrl(null);
      return;
    }
    void fetchMyFriendProfile()
      .then((p) => {
        const path = p.avatar_path ?? null;
        setAvatarPath(path);
        setAvatarUrl(publicAvatarUrl(path, Date.now()));
      })
      .catch(() => {
        setAvatarPath(null);
        setAvatarUrl(null);
      });
  }, [authUser]);

  function setProvider(visionProvider: VisionProvider) {
    updateSettings({ visionProvider });
  }

  async function onPickAvatar(source: 'camera' | 'library') {
    try {
      const uri = await pickAvatarPhoto(source);
      if (!uri) return;
      setAvatarBusy(true);
      setAvatarUrl(uri); // instant local preview
      const uploaded = await uploadAvatarFromUri(uri);
      setAvatarPath(uploaded.avatarPath);
      setAvatarUrl(uploaded.publicUrl);
      Alert.alert('Avatar saved', 'Your photo is on your profile and visible to friends.');
    } catch (e) {
      Alert.alert('Avatar upload failed', e instanceof Error ? e.message : String(e));
      // Fall back to stored remote (if any)
      setAvatarUrl(publicAvatarUrl(avatarPath, Date.now()));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function onClearAvatar() {
    try {
      setAvatarBusy(true);
      await clearAvatar();
      setAvatarPath(null);
      setAvatarUrl(null);
    } catch (e) {
      Alert.alert('Could not remove avatar', e instanceof Error ? e.message : String(e));
    } finally {
      setAvatarBusy(false);
    }
  }

  function generateTestList() {
    Alert.alert(
      'Generate test list?',
      'This replaces today’s goals with six sample items. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Generate',
          style: 'destructive',
          onPress: () => {
            seedTodayTestPlan();
            Alert.alert('Test list ready', 'Six sample goals loaded for today. Open the Today tab.');
          },
        },
      ],
    );
  }

  async function sendAllPushSamples() {
    let friendName = 'test-bot';
    let friendAvatarUrl: string | null = null;
    try {
      const friends = await Promise.race([
        listFriends(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (friends && friends.length > 0) {
        const sample =
          friends.find((f) => (f.display_name || '').toLowerCase() === 'test-bot') ?? friends[0];
        friendName = sample.display_name || sample.email || friendName;
        friendAvatarUrl = publicAvatarUrl(sample.avatar_path) ?? null;
      }
      if (!friendAvatarUrl) {
        const me = await Promise.race([
          fetchMyFriendProfile(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
        ]);
        if (me) friendAvatarUrl = publicAvatarUrl(me.avatar_path) ?? null;
      }
    } catch {
      /* preview still works without friends */
    }

    try {
      const ok = await debugFireAllNotifications(settings.stakeHuf, {
        friendName,
        friendAvatarUrl,
      });
      if (!ok) {
        Alert.alert(
          'Notifications blocked',
          'Allow notifications for Goal Notebook in iOS Settings, then try again.',
        );
        return;
      }
      Alert.alert(
        'Notifications queued',
        'Friend nudge comes first (with profile photo on the right). Switch to the Home Screen — long-press the banner if the image is collapsed.',
      );
    } catch (e) {
      Alert.alert(
        'Notification test failed',
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async function onGoogleSignIn() {
    try {
      await signInGoogle();
      Alert.alert('Signed in', 'Your plans will sync to Supabase.');
    } catch (e) {
      Alert.alert('Sign-in failed', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  async function onSignOut() {
    try {
      await signOutUser();
    } catch (e) {
      Alert.alert('Sign-out failed', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  async function onSync() {
    try {
      await syncNow();
      Alert.alert('Synced', 'Local and cloud state are up to date.');
    } catch (e) {
      Alert.alert('Sync failed', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  async function toggleEveningReminders() {
    const next = !settings.eveningReminders;
    if (!next) {
      updateSettings({ eveningReminders: false });
      await syncEveningReminders(false);
      return;
    }
    const ok = await syncEveningReminders(true);
    if (!ok) {
      updateSettings({ eveningReminders: false });
      Alert.alert(
        'Notifications blocked',
        'Allow notifications in system Settings to get 17:00 and 20:00 reminders.',
      );
      return;
    }
    updateSettings({ eveningReminders: true });
  }

  async function toggleMidnightReminder() {
    const next = !settings.midnightReminder;
    if (!next) {
      updateSettings({ midnightReminder: false });
      await syncMidnightReminders(false);
      return;
    }
    const ok = await syncMidnightReminders(true);
    if (!ok) {
      updateSettings({ midnightReminder: false });
      Alert.alert(
        'Notifications blocked',
        'Allow notifications in system Settings for the midnight day-close reminder.',
      );
      return;
    }
    updateSettings({ midnightReminder: true });
  }

  return (
    <Screen style={styles.flex}>
      <BrandMark />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Title>Settings</Title>
        <Body muted>
          {settings.stakeHuf} Ft per miss · max {settings.stakeHuf * 6} Ft/day · {TIMEZONE}
        </Body>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Account</Text>
          {!authConfigured ? (
            <Text style={styles.note}>
              Add Supabase keys to `.env` (see docs/SETUP-AUTH.md), then restart Expo to enable
              Google sign-in and cloud sync.
            </Text>
          ) : authUser ? (
            <>
              <View style={styles.avatarRow}>
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarLetter}>
                      {(authUser.email ?? '?').slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                )}
                <View style={styles.avatarActions}>
                  <GhostButton
                    label={avatarBusy ? 'Uploading…' : 'Choose photo'}
                    onPress={() => void onPickAvatar('library')}
                    disabled={avatarBusy}
                  />
                  <GhostButton
                    label="Take photo"
                    onPress={() => void onPickAvatar('camera')}
                    disabled={avatarBusy}
                  />
                  {avatarPath || avatarUrl ? (
                    <Pressable onPress={() => void onClearAvatar()} disabled={avatarBusy}>
                      <Text style={styles.clearAvatar}>Remove avatar</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
              <Text style={styles.note}>
                Signed in as {authUser.email ?? authUser.id}
                {authSyncing ? ' · syncing…' : ''}
                {'\n'}
                Midnight cloud push:{' '}
                {pushToken ? 'token registered' : 'not registered yet'}
                {'\n'}
                Local evening reminders work without this. Remote midnight push needs
                paid Apple Dev (Push) or Expo Go — Personal Team shows aps-environment error.
              </Text>
              {lastSyncError ? (
                <Text style={styles.note}>Last sync error: {lastSyncError}</Text>
              ) : null}
              <GhostButton
                label={authSyncing ? 'Syncing…' : 'Sync now'}
                onPress={() => {
                  void onSync();
                }}
                disabled={authSyncing}
              />
              <GhostButton
                label="Register push token"
                onPress={() => {
                  void registerPush().catch(() => undefined);
                }}
              />
              <GhostButton label="Sign out" onPress={() => void onSignOut()} />
            </>
          ) : (
            <>
              <Text style={styles.note}>
                Sign in with Google to back up plans, history, and settings to Supabase.
              </Text>
              <PrimaryButton
                label="Sign in with Google"
                onPress={() => {
                  void onGoogleSignIn();
                }}
              />
              <Text style={styles.note}>
                Redirect: {getAuthRedirectUrl()}
                {'\n'}
                Native also needs in Supabase Redirect URLs:{'\n'}
                goalnotebook://auth/callback
              </Text>
            </>
          )}
        </View>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Friends privacy</Text>
          <Text style={styles.note}>
            Manage friends on the Friends tab. When off, friends only see how many goals
            remain; when on, they also see today’s task text.
          </Text>
          <ToggleRow
            label="Friends can see today’s task text"
            value={settings.friendsGoalVisibility === 'full_text'}
            onPress={() => {
              const next =
                settings.friendsGoalVisibility === 'full_text' ? 'count_only' : 'full_text';
              updateSettings({ friendsGoalVisibility: next });
            }}
          />
        </View>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Reminders</Text>
          <ToggleRow
            label="Evening reminders"
            value={settings.eveningReminders}
            onPress={() => {
              void toggleEveningReminders();
            }}
          />
          <Text style={styles.note}>
            17:00 finish today’s goals · 20:00 write tomorrow’s six ({TIMEZONE}).
          </Text>
          <ToggleRow
            label="Midnight day-close"
            value={settings.midnightReminder}
            onPress={() => {
              void toggleMidnightReminder();
            }}
          />
          <Text style={styles.note}>
            Local 00:00 {TIMEZONE} — works without Apple Push. Exact Ft shows when you open the
            app (or tap the notification).
          </Text>
        </View>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Stake</Text>
          <Text style={styles.note}>
            Amount per missed goal (HUF). Default {STAKE_HUF} Ft · sink {SINK_LABEL}.
          </Text>
          <Field
            value={String(settings.stakeHuf)}
            onChangeText={(v) => {
              const n = Number(v.replace(/[^0-9]/g, ''));
              if (!Number.isFinite(n)) return;
              updateSettings({ stakeHuf: Math.min(Math.max(n, 0), 100_000) });
            }}
            keyboardType="number-pad"
            placeholder="2500"
          />
        </View>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Vision</Text>
          <Text style={styles.note}>
            Reads notebook photos. Key stays on this device only.
          </Text>
          <View style={styles.chips}>
            <ProviderChip
              label="OpenAI"
              active={settings.visionProvider === 'openai'}
              onPress={() => setProvider('openai')}
            />
            <ProviderChip
              label="Gemini"
              active={settings.visionProvider === 'gemini'}
              onPress={() => setProvider('gemini')}
            />
          </View>
          <Field
            value={settings.visionApiKey}
            onChangeText={(visionApiKey) => updateSettings({ visionApiKey })}
            placeholder={
              settings.visionProvider === 'gemini'
                ? 'Gemini API key'
                : 'OpenAI API key (sk-...)'
            }
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />
          <Text style={styles.note}>
            {settings.visionApiKey.trim()
              ? `Key saved · ${settings.visionProvider}`
              : 'No key yet — you can still type goals and toggle proof marks.'}
          </Text>
        </View>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Money</Text>
          <ToggleRow
            label="Kill switch (blocks live money)"
            value={settings.killSwitch}
            onPress={() => updateSettings({ killSwitch: !settings.killSwitch })}
          />
          <ToggleRow
            label="Live Persely transfers"
            value={settings.moneyMode === 'live'}
            danger
            onPress={() => {
              if (settings.moneyMode === 'dry_run') {
                Alert.alert(
                  'Live mode paused',
                  'Automatic Persely deposits are not enabled yet. Stakes are logged in History only.',
                );
                return;
              }
              updateSettings({ moneyMode: 'dry_run' });
            }}
          />
          <Text style={styles.note}>
            Intended deposits appear in History; no bank movement yet.
          </Text>
        </View>

        <View style={styles.block}>
          <Text style={styles.blockTitle}>Debug</Text>
          <ToggleRow
            label="Show digital check widget"
            value={settings.enableDebugChecks}
            onPress={() =>
              updateSettings({ enableDebugChecks: !settings.enableDebugChecks })
            }
          />
          {settings.enableDebugChecks ? (
            <>
              <GhostButton label="Generate test list for today" onPress={generateTestList} />
              <GhostButton
                label="Send all push notifications"
                onPress={() => {
                  void sendAllPushSamples();
                }}
              />
              <Text style={styles.note}>
                Seeds a sample day, or fires every notification type now (reminders + day-close).
              </Text>
            </>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, paddingBottom: 0 },
  content: { paddingBottom: spacing.xl, gap: spacing.md },
  block: {
    backgroundColor: colors.mist,
    padding: spacing.md,
    gap: spacing.sm,
  },
  blockTitle: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.inkMuted,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  avatarImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.accentSoft,
  },
  avatarPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 28,
    color: colors.ink,
  },
  avatarActions: {
    flex: 1,
    gap: spacing.sm,
  },
  clearAvatar: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 13,
    color: colors.danger,
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 8,
  },
  toggleLabel: {
    flex: 1,
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 16,
    color: colors.ink,
  },
  pill: {
    minWidth: 52,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 2,
    backgroundColor: colors.paperDeep,
    alignItems: 'center',
  },
  pillOn: { backgroundColor: colors.accentSoft },
  pillDanger: { backgroundColor: '#F0DADA' },
  pillText: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 12,
    color: colors.ink,
  },
  note: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.inkMuted,
    lineHeight: 18,
  },
  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 2,
  },
  chipOn: {
    backgroundColor: colors.ink,
  },
  chipText: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 14,
    color: colors.ink,
  },
  chipTextOn: {
    color: colors.mist,
  },
});
