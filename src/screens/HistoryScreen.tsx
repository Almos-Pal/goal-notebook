import { useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Body, BrandMark, EmptyState, Screen, Title } from '../components/ui';
import { formatDisplayDate } from '../domain/dates';
import { computeStreak, weeklyPerselyTotal } from '../domain/historyStats';
import { missedCount } from '../domain/plans';
import { useAppStore } from '../store';
import { useAuthStore } from '../store/authStore';
import { colors, spacing } from '../theme';

export function HistoryScreen() {
  const plans = useAppStore((s) => s.plans);
  const transfers = useAppStore((s) => s.transfers);
  const stakeHuf = useAppStore((s) => s.settings.stakeHuf);
  const session = useAuthStore((s) => s.session);
  const syncing = useAuthStore((s) => s.syncing);
  const syncNow = useAuthStore((s) => s.syncNow);

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      void syncNow().catch(() => undefined);
    }, [session, syncNow]),
  );

  const dates = Object.keys(plans).sort().reverse();
  const lifetimeLogged = transfers.reduce((sum, t) => sum + t.amount, 0);
  const streak = computeStreak(plans);
  const weekTotal = weeklyPerselyTotal(transfers);

  return (
    <Screen style={styles.flex}>
      <BrandMark />
      <ScrollView contentContainerStyle={styles.content}>
        <Title>History</Title>
        <Body muted>
          {session
            ? syncing
              ? 'Refreshing from cloud…'
              : 'Past days from this device and the cloud.'
            : 'Past days and stakes logged toward Persely. Sign in to sync across devices.'}
        </Body>

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>Streak</Text>
            <Text style={styles.statValue}>{streak}</Text>
            <Text style={styles.statMeta}>perfect days</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>This week</Text>
            <Text style={styles.statValue}>{weekTotal}</Text>
            <Text style={styles.statMeta}>Ft → Persely</Text>
          </View>
        </View>

        {transfers.length > 0 ? (
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>Lifetime toward Persely</Text>
            <Text style={styles.summaryValue}>{lifetimeLogged} Ft</Text>
            <Text style={styles.summaryMeta}>
              {transfers.length} entries · stake {stakeHuf} Ft each
            </Text>
          </View>
        ) : null}

        {dates.length === 0 ? (
          <EmptyState icon="time-outline" message="No days yet. Confirm a plan to start." />
        ) : (
          dates.map((date) => {
            const plan = plans[date];
            const dayTransfers = transfers.filter((t) => t.date === date);
            const missed = missedCount(plan);
            const done = plan.goals.filter((g) => g.status === 'done').length;
            const dayTotal = dayTransfers.reduce((sum, t) => sum + t.amount, 0);
            return (
              <View key={date} style={styles.card}>
                <Text style={styles.date}>{formatDisplayDate(date)}</Text>
                <Text style={styles.meta}>
                  {done} done · {missed} missed · {plan.enforcedAt ? 'closed' : 'open'}
                </Text>
                {plan.goals
                  .slice()
                  .sort((a, b) => a.position - b.position)
                  .map((g) => (
                    <Text key={g.id} style={styles.goalLine}>
                      {g.status === 'done' ? '✓' : g.status === 'missed' ? '×' : '·'} {g.text}
                    </Text>
                  ))}
                {dayTransfers.length > 0 ? (
                  <Text style={styles.xfer}>
                    {dayTotal} Ft → Persely ({dayTransfers.length} × {stakeHuf} Ft)
                  </Text>
                ) : plan.enforcedAt ? (
                  <Text style={styles.clear}>Closed · nothing missed</Text>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, paddingBottom: 0 },
  content: { paddingBottom: spacing.xl, gap: spacing.md },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stat: {
    flex: 1,
    padding: spacing.md,
    backgroundColor: colors.mist,
    borderLeftWidth: 3,
    borderLeftColor: colors.ink,
  },
  statLabel: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkMuted,
  },
  statValue: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 28,
    color: colors.ink,
    marginTop: 4,
  },
  statMeta: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: 2,
  },
  summary: {
    padding: spacing.md,
    backgroundColor: colors.accentSoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
  },
  summaryLabel: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkMuted,
  },
  summaryValue: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 28,
    color: colors.ink,
    marginTop: 4,
  },
  summaryMeta: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: 2,
  },
  card: {
    padding: spacing.md,
    backgroundColor: colors.mist,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    gap: 4,
  },
  date: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 18,
    color: colors.ink,
  },
  meta: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.inkMuted,
    marginBottom: 6,
  },
  goalLine: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 15,
    color: colors.ink,
    lineHeight: 22,
  },
  xfer: {
    marginTop: 8,
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 13,
    color: colors.warn,
  },
  clear: {
    marginTop: 8,
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.done,
  },
});
