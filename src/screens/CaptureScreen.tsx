import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlanScreen } from './PlanScreen';
import { ProofScreen } from './ProofScreen';
import { todayBudapest, tomorrowBudapest } from '../domain/dates';
import { useAppStore } from '../store';
import type { DayPlan } from '../domain/types';
import { colors, spacing } from '../theme';

type CaptureMode = 'plan' | 'proof';

function defaultCaptureMode(plans: Record<string, DayPlan>): CaptureMode {
  const tomorrow = tomorrowBudapest();
  const today = todayBudapest();
  const tomorrowPlan = plans[tomorrow];
  const todayPlan = plans[today];
  if (!tomorrowPlan) return 'plan';
  if (todayPlan && !todayPlan.proofCaptureId) return 'proof';
  return 'plan';
}

export function CaptureScreen() {
  const [mode, setMode] = useState<CaptureMode>(() =>
    defaultCaptureMode(useAppStore.getState().plans),
  );

  return (
    <View style={styles.root}>
      <View style={styles.segmentWrap}>
        <View style={styles.segment}>
          <Pressable
            onPress={() => setMode('plan')}
            style={[styles.segBtn, mode === 'plan' && styles.segBtnActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === 'plan' }}
          >
            <Text style={[styles.segLabel, mode === 'plan' && styles.segLabelActive]}>Plan</Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('proof')}
            style={[styles.segBtn, mode === 'proof' && styles.segBtnActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === 'proof' }}
          >
            <Text style={[styles.segLabel, mode === 'proof' && styles.segLabelActive]}>Proof</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.body}>{mode === 'plan' ? <PlanScreen /> : <ProofScreen />}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  segmentWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.mist,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    borderRadius: 2,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 1,
  },
  segBtnActive: {
    backgroundColor: colors.ink,
  },
  segLabel: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 14,
    color: colors.inkMuted,
  },
  segLabelActive: {
    color: colors.mist,
  },
  body: { flex: 1 },
});
