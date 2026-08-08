import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Goal } from '../domain/types';
import { colors, spacing } from '../theme';

export function GoalRow({
  goal,
  onToggle,
  interactive,
}: {
  goal: Goal;
  onToggle?: () => void;
  interactive?: boolean;
}) {
  const done = goal.status === 'done';
  const missed = goal.status === 'missed';

  return (
    <Pressable
      onPress={interactive ? onToggle : undefined}
      disabled={!interactive}
      style={styles.row}
    >
      <View
        style={[
          styles.box,
          done && styles.boxDone,
          missed && styles.boxMissed,
        ]}
      >
        {(done || missed) && (
          <Text style={styles.mark}>{missed ? '×' : '✓'}</Text>
        )}
      </View>
      <View style={styles.textWrap}>
        <Text style={[styles.pos]}>{goal.position}</Text>
        <Text
          style={[
            styles.text,
            done && styles.textDone,
            missed && styles.textMissed,
          ]}
        >
          {goal.text}
        </Text>
        {goal.completedVia === 'proof' && (
          <Text style={styles.via}>via proof photo</Text>
        )}
        {goal.completedVia === 'debug' && (
          <Text style={styles.viaDebug}>via debug</Text>
        )}
        {missed && <Text style={styles.viaMissed}>missed · stake queued</Text>}
      </View>
    </Pressable>
  );
}

export function GoalList({
  goals,
  onToggle,
  interactive,
}: {
  goals: Goal[];
  onToggle?: (goalId: string) => void;
  interactive?: boolean;
}) {
  return (
    <View style={styles.list}>
      {goals
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((goal) => (
          <GoalRow
            key={goal.id}
            goal={goal}
            interactive={interactive}
            onToggle={onToggle ? () => onToggle(goal.id) : undefined}
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  box: {
    width: 28,
    height: 28,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  boxDone: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.done,
  },
  boxMissed: {
    backgroundColor: '#F0DADA',
    borderColor: colors.missed,
  },
  mark: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 16,
    color: colors.ink,
  },
  textWrap: {
    flex: 1,
  },
  pos: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 11,
    color: colors.inkMuted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  text: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 18,
    color: colors.ink,
    marginTop: 2,
  },
  textDone: {
    textDecorationLine: 'line-through',
    color: colors.inkMuted,
  },
  textMissed: {
    color: colors.missed,
  },
  via: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 12,
    color: colors.done,
    marginTop: 2,
  },
  viaDebug: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 12,
    color: colors.debug,
    marginTop: 2,
  },
  viaMissed: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 12,
    color: colors.missed,
    marginTop: 2,
  },
});
