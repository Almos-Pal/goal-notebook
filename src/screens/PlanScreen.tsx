import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Body,
  BrandMark,
  Field,
  GhostButton,
  IconButton,
  PrimaryButton,
  Screen,
  Title,
} from '../components/ui';
import { PhotoPreview, pickNotebookPhoto } from '../lib/photos';
import { GOAL_COUNT } from '../domain/constants';
import {
  formatDisplayDate,
  todayBudapest,
  tomorrowBudapest,
  yesterdayBudapest,
} from '../domain/dates';
import { OcrError } from '../domain/ocr';
import { emptyGoalTexts } from '../domain/plans';
import { extractPlanGoalsFromImage } from '../services/visionOcr';
import { useAppStore } from '../store';
import { colors, spacing } from '../theme';

type PlanTarget = 'yesterday' | 'today' | 'tomorrow';

function dateForTarget(target: PlanTarget): string {
  if (target === 'yesterday') return yesterdayBudapest();
  if (target === 'today') return todayBudapest();
  return tomorrowBudapest();
}

export function PlanScreen() {
  const [target, setTarget] = useState<PlanTarget>('tomorrow');
  const date = dateForTarget(target);
  const existing = useAppStore((s) => s.plans[date]);
  const savePlanFromTexts = useAppStore((s) => s.savePlanFromTexts);
  const editPlanTexts = useAppStore((s) => s.editPlanTexts);
  const captures = useAppStore((s) => s.captures);
  const settings = useAppStore((s) => s.settings);

  const [texts, setTexts] = useState<string[]>(emptyGoalTexts);
  const [imageUri, setImageUri] = useState<string | undefined>();
  const [rawOcrJson, setRawOcrJson] = useState<string | undefined>();
  const [scanning, setScanning] = useState(false);

  // Hydrate the form only when switching days — never while typing
  // (store/sync updates used to reset fields mid-edit).
  useEffect(() => {
    const plan = useAppStore.getState().plans[date];
    if (!plan) {
      setTexts(emptyGoalTexts());
      setImageUri(undefined);
      setRawOcrJson(undefined);
      return;
    }
    setTexts(
      plan.goals
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((g) => g.text),
    );
    const capId = plan.planCaptureId;
    setImageUri(capId ? useAppStore.getState().captures[capId]?.uri : undefined);
  }, [date]);

  const ready = useMemo(
    () => texts.every((t) => t.trim().length > 0) && texts.length === GOAL_COUNT,
    [texts],
  );

  const dayClosed = Boolean(existing?.enforcedAt);
  /** Wording fixes always OK; full replace only while day still open. */
  const canReplacePlan = Boolean(existing && !dayClosed);

  async function addPhoto(source: 'camera' | 'library') {
    const uri = await pickNotebookPhoto(source);
    if (!uri) return;
    setImageUri(uri);
    setScanning(true);
    try {
      if (!settings.visionApiKey.trim()) {
        Alert.alert(
          'API key needed',
          'Photo saved. Add a vision key in Settings, then tap “Scan again”, or type the six goals.',
        );
        return;
      }
      const result = await extractPlanGoalsFromImage({
        imageUri: uri,
        provider: settings.visionProvider,
        apiKey: settings.visionApiKey,
      });
      setTexts(result.goals);
      setRawOcrJson(JSON.stringify(result.raw));
      const filled = result.goals.filter((g) => g.trim()).length;
      Alert.alert(
        'Scan ready',
        filled === GOAL_COUNT
          ? 'Six goals detected. Review and confirm.'
          : `Found ${filled} of 6 — fill any empty lines, then confirm.`,
      );
    } catch (e) {
      const msg = e instanceof OcrError || e instanceof Error ? e.message : 'Scan failed';
      Alert.alert('Scan failed', `${msg}\n\nYou can still type the goals manually.`);
    } finally {
      setScanning(false);
    }
  }

  async function rerunOcr() {
    if (!imageUri) {
      Alert.alert('No photo', 'Take or pick a notebook photo first.');
      return;
    }
    if (!settings.visionApiKey.trim()) {
      Alert.alert('API key needed', 'Add a vision API key in Settings.');
      return;
    }
    setScanning(true);
    try {
      const result = await extractPlanGoalsFromImage({
        imageUri,
        provider: settings.visionProvider,
        apiKey: settings.visionApiKey,
      });
      setTexts(result.goals);
      setRawOcrJson(JSON.stringify(result.raw));
      Alert.alert('Scan updated', 'Review the six lines and confirm.');
    } catch (e) {
      const msg = e instanceof OcrError || e instanceof Error ? e.message : 'Scan failed';
      Alert.alert('Scan failed', msg);
    } finally {
      setScanning(false);
    }
  }

  function createPlan() {
    try {
      savePlanFromTexts(date, texts, imageUri, rawOcrJson);
      const label =
        target === 'yesterday' ? 'yesterday' : target === 'today' ? 'today' : formatDisplayDate(date);
      Alert.alert('Saved', `Six goals locked for ${label}.`);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  function saveEdits() {
    try {
      editPlanTexts(date, texts);
      Alert.alert(
        'Edits saved',
        dayClosed
          ? 'Wording updated. Done / missed status and Persely log kept.'
          : 'Wording updated; checkmarks kept.',
      );
    } catch (e) {
      Alert.alert('Could not edit', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  function replaceEntirePlan() {
    if (dayClosed) {
      Alert.alert('Day closed', 'Cannot replace a closed day. You can still edit the wording.');
      return;
    }
    Alert.alert(
      'Replace plan?',
      'Recreates all six goals as open and clears checkmarks for that day.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: createPlan,
        },
      ],
    );
  }

  function selectTarget(next: PlanTarget) {
    if (next === target) return;
    setTarget(next);
  }

  const targetHint =
    target === 'yesterday'
      ? ' · catch-up / fix yesterday’s list'
      : target === 'today'
        ? ' · same-day plan'
        : ' · default next-day plan';

  return (
    <Screen style={styles.flex}>
      <BrandMark />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Title>Plan</Title>
        <Body muted>Photograph the notebook page, or type the list.</Body>

        <View style={styles.targetRow}>
          {(
            [
              ['yesterday', 'Yesterday'],
              ['today', 'Today'],
              ['tomorrow', 'Tomorrow'],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => selectTarget(key)}
              style={[styles.targetChip, target === key && styles.targetChipOn]}
            >
              <Text style={[styles.targetText, target === key && styles.targetTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <Body muted>
          {formatDisplayDate(date)} · exactly 6 goals
          {targetHint}
          {dayClosed ? ' · closed (wording still editable)' : ''}
        </Body>

        <View style={styles.photoActions}>
          <View style={styles.flexBtn}>
            <IconButton
              icon="camera-outline"
              label="Camera"
              onPress={() => addPhoto('camera')}
              disabled={scanning}
            />
          </View>
          <View style={styles.flexBtn}>
            <IconButton
              icon="images-outline"
              label="Library"
              onPress={() => addPhoto('library')}
              disabled={scanning}
            />
          </View>
        </View>
        {imageUri ? (
          <View style={styles.preview}>
            <PhotoPreview uri={imageUri} />
          </View>
        ) : null}

        {scanning ? (
          <View style={styles.scanning}>
            <ActivityIndicator color={colors.ink} />
            <Text style={styles.scanningText}>Reading notebook…</Text>
          </View>
        ) : null}

        {imageUri && !scanning ? (
          <View style={styles.rerun}>
            <GhostButton label="Scan again" onPress={rerunOcr} />
          </View>
        ) : null}

        {texts.map((text, i) => (
          <Field
            key={i}
            value={text}
            onChangeText={(v) => {
              const next = [...texts];
              next[i] = v;
              setTexts(next);
            }}
            placeholder={`Goal ${i + 1}`}
            autoCapitalize="sentences"
            editable={!scanning}
          />
        ))}

        {!existing ? (
          <PrimaryButton
            label={
              target === 'yesterday'
                ? 'Confirm 6 goals for yesterday'
                : target === 'today'
                  ? 'Confirm 6 goals for today'
                  : 'Confirm 6 goals'
            }
            onPress={createPlan}
            disabled={!ready || scanning}
          />
        ) : (
          <View style={styles.editActions}>
            <PrimaryButton
              label="Save edits"
              onPress={saveEdits}
              disabled={!ready || scanning}
            />
            {canReplacePlan ? (
              <GhostButton
                label="Replace whole plan"
                onPress={replaceEntirePlan}
                disabled={!ready || scanning}
              />
            ) : (
              <Body muted>Day closed — status & Persely log stay; wording can still change.</Body>
            )}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, paddingBottom: 0 },
  content: { paddingBottom: spacing.xl },
  targetRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  targetChip: {
    flex: 1,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.mist,
    alignItems: 'center',
  },
  targetChipOn: {
    borderColor: colors.ink,
    backgroundColor: colors.accentSoft,
  },
  targetText: {
    fontFamily: 'SourceSans3_600SemiBold',
    fontSize: 13,
    color: colors.inkMuted,
  },
  targetTextOn: {
    color: colors.ink,
  },
  photoActions: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  flexBtn: { flex: 1 },
  preview: {
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  scanning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  scanningText: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 15,
    color: colors.inkMuted,
  },
  rerun: { marginBottom: spacing.md },
  editActions: { gap: spacing.sm },
});
