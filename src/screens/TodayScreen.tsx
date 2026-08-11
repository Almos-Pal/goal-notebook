import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { DebugWidget } from '../components/DebugWidget';
import { GoalList } from '../components/GoalList';
import { Body, BrandMark, EmptyState, GhostButton, PrimaryButton, Screen, Title } from '../components/ui';
import { formatDisplayDate, todayBudapest } from '../domain/dates';
import { pendingCount } from '../domain/plans';
import { useAppStore } from '../store';
import { spacing } from '../theme';

function summarizeEnforcement(result: {
  enforcedDates: string[];
  transferCount: number;
  totalHuf: number;
}): string {
  if (result.enforcedDates.length === 0) {
    return 'Nothing to close — day already sealed, or no past-due plans.';
  }
  if (result.transferCount === 0) {
    return `🎉 Hurray! Closed ${result.enforcedDates.join(', ')} — all done, 0 Ft to Persely.`;
  }
  return (
    `Closed: ${result.enforcedDates.join(', ')}\n` +
    `💸 Missed goals: ${result.transferCount}\n` +
    `Send to OTP Persely: ${result.totalHuf} Ft`
  );
}

export function TodayScreen() {
  const date = todayBudapest();
  const plan = useAppStore((s) => s.plans[date]);
  const settings = useAppStore((s) => s.settings);
  const setGoalStatus = useAppStore((s) => s.setGoalStatus);
  const checkAllDebug = useAppStore((s) => s.checkAllDebug);
  const uncheckAllDebug = useAppStore((s) => s.uncheckAllDebug);
  const runEnforcement = useAppStore((s) => s.runEnforcement);
  const enforceSpecificDate = useAppStore((s) => s.enforceSpecificDate);
  const [enforcing, setEnforcing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const result = await runEnforcement();
          if (active && result.enforcedDates.length > 0) {
            Alert.alert(
              result.transferCount === 0 ? '🎉 Perfect day' : '📒 Day closed',
              summarizeEnforcement(result),
            );
          }
        } catch {
          /* ignore background failures */
        }
      })();
      return () => {
        active = false;
      };
    }, [runEnforcement]),
  );

  async function withEnforcing(fn: () => Promise<void>) {
    setEnforcing(true);
    try {
      await fn();
    } finally {
      setEnforcing(false);
    }
  }

  return (
    <Screen style={styles.flex}>
      <BrandMark />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroGap} />
        <Title>Today</Title>
        <Body muted>{formatDisplayDate(date)}</Body>

        {!plan ? (
          <EmptyState
            icon="list-outline"
            message="No goals for today yet. On Plan, choose Today (catch-up) or confirm tomorrow’s six."
          />
        ) : (
          <>
            <Body muted>
              {plan.enforcedAt
                ? 'Day closed. Open goals were marked missed.'
                : `${pendingCount(plan)} open · ${settings.stakeHuf} Ft each if missed`}
            </Body>
            <GoalList
              goals={plan.goals}
              interactive={settings.enableDebugChecks && !plan.enforcedAt}
              onToggle={(goalId) => {
                const g = plan.goals.find((x) => x.id === goalId);
                if (!g || g.status === 'missed') return;
                setGoalStatus(
                  date,
                  goalId,
                  g.status === 'done' ? 'pending' : 'done',
                  'debug',
                );
              }}
            />
            <DebugWidget
              visible={settings.enableDebugChecks && !plan.enforcedAt}
              onCheckAll={() => checkAllDebug(date)}
              onUncheckAll={() => uncheckAllDebug(date)}
            />
          </>
        )}

        <View style={styles.footer}>
          <PrimaryButton
            label={enforcing ? 'Working…' : 'Close past days'}
            onPress={() =>
              withEnforcing(async () => {
                const result = await runEnforcement();
                Alert.alert(
                  result.transferCount === 0 && result.enforcedDates.length > 0
                    ? '🎉 Perfect day'
                    : 'Enforcement',
                  summarizeEnforcement(result),
                );
              })
            }
            disabled={enforcing}
          />
          {plan && !plan.enforcedAt ? (
            <GhostButton
              label={enforcing ? 'Working…' : 'Simulate midnight'}
              disabled={enforcing}
              onPress={() =>
                Alert.alert(
                  'Simulate midnight?',
                  `Marks remaining open goals as missed and logs ${settings.stakeHuf} Ft each for Persely. No real bank transfer.`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Close today',
                      style: 'destructive',
                      onPress: () =>
                        withEnforcing(async () => {
                          const result = await enforceSpecificDate(date);
                          Alert.alert(
                            result.transferCount === 0
                              ? '🎉 Perfect day'
                              : '📒 Today closed',
                            summarizeEnforcement(result),
                          );
                        }),
                    },
                  ],
                )
              }
            />
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, paddingBottom: 0 },
  content: { paddingBottom: spacing.xl, gap: spacing.xs },
  heroGap: { height: spacing.sm },
  footer: { marginTop: spacing.xl, gap: spacing.sm },
});
