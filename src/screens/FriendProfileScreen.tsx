import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { Body, Screen } from '../components/ui';
import { AvatarView } from '../components/AvatarView';
import {
  BoostIcon,
  PokeIcon,
  PrivacyLockIcon,
  PrivacyOpenIcon,
  ProgressRing,
} from '../components/friends/FriendsIcons';
import { colors, spacing } from '../theme';
import {
  friendlyRpcError,
  getFriendTodaySummary,
  sendFriendPoke,
  type FriendTodaySummary,
} from '../services/friends';

export type FriendsStackParamList = {
  FriendsHome: undefined;
  FriendProfile: {
    friendId: string;
    displayName: string | null;
    email: string | null;
    theirBoost: number;
    pokedToday: boolean;
    avatarPath?: string | null;
  };
};

type ProfileRoute = RouteProp<FriendsStackParamList, 'FriendProfile'>;

export function FriendProfileScreen() {
  const route = useRoute<ProfileRoute>();
  const { friendId, displayName, email, theirBoost, pokedToday: pokedInitial, avatarPath } =
    route.params;
  const name = displayName || email || 'Friend';

  const [summary, setSummary] = useState<FriendTodaySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [pokedToday, setPokedToday] = useState(pokedInitial);
  const [poking, setPoking] = useState(false);
  const [pokeFlash, setPokeFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await getFriendTodaySummary(friendId);
      setSummary(s);
    } catch (e) {
      setError(friendlyRpcError(e));
    } finally {
      setLoading(false);
    }
  }, [friendId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const done = summary?.done ?? 0;
  const total = summary?.total || 6;
  const pending = summary?.pending ?? 0;
  const canPoke =
    !pokedToday && !!summary?.has_plan && pending > 0 && !poking && !loading;

  const onPoke = async () => {
    setPokeFlash(true);
    setPoking(true);
    try {
      await sendFriendPoke(friendId);
      setPokedToday(true);
      await reload();
    } catch (e) {
      Alert.alert('Poke failed', friendlyRpcError(e));
    } finally {
      setPoking(false);
      setTimeout(() => setPokeFlash(false), 280);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.pad}>
        <View style={styles.hero}>
          <AvatarView avatarPath={avatarPath} name={name} size={64} />
          <Text style={styles.name}>{name}</Text>
          <View style={styles.boostChip}>
            <BoostIcon size={18} />
            <Text style={styles.boostText}>{theirBoost} boost</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.ink} style={{ marginTop: spacing.lg }} />
        ) : error ? (
          <Body muted>{error}</Body>
        ) : (
          <View style={styles.todayBlock}>
            <View style={styles.todayHead}>
              <Text style={styles.sectionLabel}>Today</Text>
              {summary?.visibility === 'full_text' ? (
                <PrivacyOpenIcon size={14} />
              ) : (
                <PrivacyLockIcon size={14} />
              )}
            </View>
            <View style={styles.progressRow}>
              <ProgressRing done={done} total={total} size={52} />
              <View style={styles.progressCopy}>
                <Text style={styles.progressBig}>
                  {!summary?.has_plan ? 'No plan' : `${done}/${total}`}
                </Text>
                <Text style={styles.progressSub}>
                  {!summary?.has_plan
                    ? 'They have not confirmed today’s six yet'
                    : pending > 0
                      ? `${pending} still open`
                      : 'All caught up'}
                </Text>
              </View>
            </View>

            {summary?.visibility === 'full_text' && summary.goals ? (
              <View style={styles.goals}>
                {summary.goals.map((g) => (
                  <Text key={g.position} style={styles.goalLine} numberOfLines={2}>
                    {g.status === 'done' ? '✓' : '○'} {g.text}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        )}

        <Pressable
          onPress={() => void onPoke()}
          disabled={!canPoke}
          style={({ pressed }) => [
            styles.pokeCta,
            (!canPoke || pressed) && styles.pokeCtaDim,
            pokeFlash && styles.pokeCtaFlash,
          ]}
        >
          <PokeIcon size={22} color={canPoke ? colors.white : colors.inkMuted} />
          <Text style={[styles.pokeCtaLabel, !canPoke && { color: colors.inkMuted }]}>
            {pokedToday ? 'Poke sent today' : poking ? 'Sending…' : 'Poke'}
          </Text>
        </Pressable>

        <Text style={styles.footnote}>
          Profile shows today’s progress only. Shared streaks are not available yet.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    paddingTop: spacing.sm,
  },
  hero: {
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  name: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 24,
    color: colors.ink,
    textAlign: 'center',
  },
  boostChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  boostText: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 13,
    color: colors.inkMuted,
  },
  todayBlock: {
    marginBottom: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  todayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: spacing.md,
  },
  sectionLabel: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 12,
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  progressCopy: { flex: 1, minWidth: 0 },
  progressBig: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 28,
    color: colors.ink,
  },
  progressSub: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 14,
    color: colors.inkMuted,
    marginTop: 2,
  },
  goals: {
    marginTop: spacing.md,
    gap: 6,
  },
  goalLine: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 15,
    color: colors.ink,
    lineHeight: 20,
  },
  pokeCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 2,
  },
  pokeCtaDim: {
    backgroundColor: colors.paperDeep,
  },
  pokeCtaFlash: {
    transform: [{ scale: 1.03 }],
  },
  pokeCtaLabel: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 16,
    color: colors.white,
  },
  footnote: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: spacing.lg,
    textAlign: 'center',
  },
});
