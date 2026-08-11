import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import { Body, GhostButton, PrimaryButton, Screen, Title } from '../components/ui';
import { AvatarView } from '../components/AvatarView';
import {
  BoostIcon,
  FriendsEmptyIcon,
  InviteIcon,
  PokeIcon,
  PrivacyLockIcon,
  PrivacyOpenIcon,
  ProgressRing,
} from '../components/friends/FriendsIcons';
import { colors, spacing } from '../theme';
import { useAuthStore } from '../store/authStore';
import {
  acceptFriendInvite,
  fetchMyFriendProfile,
  friendlyRpcError,
  getFriendTodaySummary,
  inviteDeepLink,
  listFriends,
  sendFriendPoke,
  type FriendListItem,
  type FriendTodaySummary,
  type MyFriendProfile,
} from '../services/friends';
import type { FriendsStackParamList } from './FriendProfileScreen';

type RowState = FriendListItem & {
  summary?: FriendTodaySummary;
  poking?: boolean;
};

type FriendsNav = NativeStackNavigationProp<FriendsStackParamList, 'FriendsHome'>;

export function FriendsScreen() {
  const navigation = useNavigation<FriendsNav>();
  const session = useAuthStore((s) => s.session);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<MyFriendProfile | null>(null);
  const [rows, setRows] = useState<RowState[]>([]);
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pokeFlash, setPokeFlash] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!session) {
      setLoading(false);
      setProfile(null);
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const me = await fetchMyFriendProfile();
      setProfile(me);
      const friends = await listFriends();
      const withSummaries: RowState[] = await Promise.all(
        friends.map(async (f) => {
          try {
            const summary = await getFriendTodaySummary(f.friend_id);
            return { ...f, summary };
          } catch {
            return { ...f };
          }
        }),
      );
      setRows(withSummaries);
    } catch (e) {
      setError(friendlyRpcError(e));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const inviteMessage = (code: string) => {
    const link = inviteDeepLink(code);
    return `Add me on Goal Notebook: code ${code}\n${link}`;
  };

  const onCopyCode = async () => {
    const code = profile?.invite_code?.trim();
    if (!code) {
      Alert.alert(
        'No invite code yet',
        error ??
          'Sign in and wait for your code to load. If this keeps happening, the Friends migration may not be applied in Supabase.',
      );
      return;
    }
    try {
      const ok = await Clipboard.setStringAsync(code);
      if (!ok) throw new Error('Clipboard write was denied.');
      Alert.alert('Copied', `Invite code ${code} is on your clipboard.`);
    } catch (e) {
      // Fallback: share sheet can still get the code onto another app.
      try {
        await Share.share({ message: code });
      } catch {
        Alert.alert('Copy failed', e instanceof Error ? e.message : String(e));
      }
    }
  };

  const onShare = async () => {
    const code = profile?.invite_code?.trim();
    if (!code) {
      Alert.alert(
        'No invite code yet',
        error ??
          'Sign in and wait for your code to load. If this keeps happening, the Friends migration may not be applied in Supabase.',
      );
      return;
    }
    try {
      await Share.share({ message: inviteMessage(code) });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // iOS rejects when the user dismisses the sheet — ignore that.
      if (/not share|dismiss|cancel/i.test(msg)) return;
      Alert.alert('Share failed', msg);
    }
  };

  const onAccept = async () => {
    if (!codeInput.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await acceptFriendInvite(codeInput);
      setCodeInput('');
      await reload();
    } catch (e) {
      setError(friendlyRpcError(e));
    } finally {
      setBusy(false);
    }
  };

  const onPoke = async (friendId: string) => {
    setPokeFlash(friendId);
    setRows((prev) =>
      prev.map((r) => (r.friend_id === friendId ? { ...r, poking: true } : r)),
    );
    try {
      await sendFriendPoke(friendId);
      await reload();
    } catch (e) {
      Alert.alert('Poke failed', friendlyRpcError(e));
      setRows((prev) =>
        prev.map((r) => (r.friend_id === friendId ? { ...r, poking: false } : r)),
      );
    } finally {
      setTimeout(() => setPokeFlash(null), 280);
    }
  };

  if (!session) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={styles.signedOut}>
            <FriendsEmptyIcon />
            <Title>Friends</Title>
            <Body muted>
              Sign in under More → Settings to invite friends and send pokes.
            </Body>
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.pad}>
        <View style={styles.hero}>
          <View style={styles.accentTick} />
          <View style={styles.heroText}>
            <Text style={styles.heroTitle}>Friends</Text>
            <Text style={styles.heroSub}>nudge · boost · stay accountable</Text>
          </View>
          <View style={styles.boostWrap}>
            <BoostIcon size={26} />
            <Text style={styles.boostScore}>{profile?.boost_points ?? 0}</Text>
            <Text style={styles.boostLabel}>boost</Text>
          </View>
        </View>

        <View style={styles.inviteStrip}>
          <View style={styles.inviteHead}>
            <InviteIcon size={22} />
            <Text style={styles.blockTitle}>Your invite</Text>
          </View>
          <Text style={styles.code}>{profile?.invite_code ?? '········'}</Text>
          {!profile?.invite_code && !loading ? (
            <Text style={styles.codeHint}>
              {error ?? 'Invite code unavailable — pull to refresh after applying the Friends SQL migration.'}
            </Text>
          ) : null}
          <View style={styles.rowBtns}>
            <GhostButton
              label="Copy code"
              onPress={() => void onCopyCode()}
              disabled={loading || !profile?.invite_code}
              style={styles.rowBtn}
            />
            <GhostButton
              label="Share link"
              onPress={() => void onShare()}
              disabled={loading || !profile?.invite_code}
              style={styles.rowBtn}
            />
          </View>
          <Text style={styles.acceptLabel}>Accept a friend’s code</Text>
          <TextInput
            value={codeInput}
            onChangeText={setCodeInput}
            autoCapitalize="characters"
            placeholder="ABCD1234"
            placeholderTextColor={colors.inkMuted}
            style={styles.input}
          />
          <PrimaryButton label="Add friend" onPress={() => void onAccept()} disabled={busy} />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.listTitle}>Today</Text>

        {loading ? (
          <ActivityIndicator color={colors.ink} style={{ marginTop: spacing.lg }} />
        ) : rows.length === 0 ? (
          <View style={styles.empty}>
            <FriendsEmptyIcon />
            <Text style={styles.emptyTitle}>No friends yet</Text>
            <Text style={styles.emptyBody}>
              Share your code. When they finish a goal after your poke, you earn boost.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {rows.map((row, i) => {
              const name = row.display_name || row.email || 'Friend';
              const summary = row.summary;
              const done = summary?.done ?? 0;
              const total = summary?.total || 6;
              const pending = summary?.pending ?? 0;
              const canPoke =
                !row.poked_today &&
                !!summary?.has_plan &&
                pending > 0 &&
                !row.poking;
              const scaled = pokeFlash === row.friend_id;
              return (
                <View key={row.friend_id}>
                  {i > 0 ? <View style={styles.hairline} /> : null}
                  <Pressable
                    onPress={() =>
                      navigation.navigate('FriendProfile', {
                        friendId: row.friend_id,
                        displayName: row.display_name,
                        email: row.email,
                        theirBoost: row.their_boost,
                        pokedToday: row.poked_today,
                        avatarPath: row.avatar_path ?? null,
                      })
                    }
                    style={({ pressed }) => [
                      styles.friendRow,
                      pressed && styles.friendRowPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${name} profile`}
                  >
                    <AvatarView avatarPath={row.avatar_path} name={name} size={36} />
                    <View style={styles.friendMain}>
                      <View style={styles.nameRow}>
                        <Text style={styles.friendName} numberOfLines={1}>
                          {name}
                        </Text>
                        {summary?.visibility === 'full_text' ? (
                          <PrivacyOpenIcon size={14} />
                        ) : (
                          <PrivacyLockIcon size={14} />
                        )}
                      </View>
                      <Text style={styles.progressMeta}>
                        {!summary?.has_plan
                          ? 'No plan today'
                          : `${done}/${total} done`}
                      </Text>
                      {summary?.visibility === 'full_text' && summary.goals ? (
                        <View style={styles.goalSnips}>
                          {summary.goals.slice(0, 3).map((g) => (
                            <Text key={g.position} style={styles.goalSnip} numberOfLines={1}>
                              {g.status === 'done' ? '✓' : '○'} {g.text}
                            </Text>
                          ))}
                        </View>
                      ) : null}
                    </View>
                    <ProgressRing done={done} total={total} size={34} />
                    <Pressable
                      onPress={() => void onPoke(row.friend_id)}
                      disabled={!canPoke}
                      style={({ pressed }) => [
                        styles.pokeBtn,
                        (!canPoke || pressed) && styles.pokeBtnDim,
                        scaled && styles.pokeBtnScaled,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Poke ${name}`}
                    >
                      <PokeIcon size={18} color={canPoke ? colors.white : colors.inkMuted} />
                      <Text
                        style={[
                          styles.pokeLabel,
                          !canPoke && { color: colors.inkMuted },
                        ]}
                      >
                        {row.poked_today ? 'Sent' : 'Poke'}
                      </Text>
                    </Pressable>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.footnote}>
          Pokes are intent only — notebook proof still counts for midnight stakes.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  accentTick: {
    width: 4,
    height: 28,
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
  heroText: { flex: 1 },
  heroTitle: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 28,
    color: colors.ink,
  },
  heroSub: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: 2,
  },
  boostWrap: {
    alignItems: 'center',
    minWidth: 56,
  },
  boostScore: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 22,
    color: colors.ink,
    marginTop: 2,
  },
  boostLabel: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 10,
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  inviteStrip: {
    marginBottom: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  inviteHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: spacing.sm,
  },
  blockTitle: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 12,
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  code: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 28,
    letterSpacing: 3,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  rowBtns: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  rowBtn: {
    flex: 1,
  },
  codeHint: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.warn,
    marginBottom: spacing.sm,
  },
  acceptLabel: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 13,
    color: colors.inkMuted,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.mist,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 16,
    letterSpacing: 2,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  listTitle: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 12,
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  list: {
    marginBottom: spacing.md,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    marginLeft: 52,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  friendRowPressed: {
    opacity: 0.85,
  },
  signedOut: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    gap: spacing.sm,
  },
  friendMain: { flex: 1, minWidth: 0 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  friendName: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 15,
    color: colors.ink,
    flexShrink: 1,
  },
  progressMeta: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: 2,
  },
  goalSnips: { marginTop: 4, gap: 1 },
  goalSnip: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 11,
    color: colors.inkMuted,
  },
  pokeBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    minWidth: 56,
  },
  pokeBtnDim: {
    backgroundColor: colors.paperDeep,
  },
  pokeBtnScaled: {
    transform: [{ scale: 1.08 }],
  },
  pokeLabel: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 10,
    color: colors.white,
    marginTop: 2,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 18,
    color: colors.ink,
  },
  emptyBody: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 14,
    color: colors.inkMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  footnote: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: spacing.md,
  },
  error: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 13,
    color: colors.danger,
    marginBottom: spacing.sm,
  },
});
