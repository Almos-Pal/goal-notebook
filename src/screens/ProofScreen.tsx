import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Body,
  BrandMark,
  EmptyState,
  GhostButton,
  IconButton,
  PrimaryButton,
  Screen,
  Title,
} from '../components/ui';
import { PhotoPreview, pickNotebookPhoto } from '../lib/photos';
import { formatDisplayDate, todayBudapest } from '../domain/dates';
import { OcrError } from '../domain/ocr';
import { detectProofCheckmarksFromImage } from '../services/visionOcr';
import { useAppStore } from '../store';
import { colors, spacing } from '../theme';

export function ProofScreen() {
  const date = todayBudapest();
  const plan = useAppStore((s) => s.plans[date]);
  const applyProof = useAppStore((s) => s.applyProof);
  const captures = useAppStore((s) => s.captures);
  const settings = useAppStore((s) => s.settings);

  const [imageUri, setImageUri] = useState<string | undefined>(() => {
    if (!plan?.proofCaptureId) return undefined;
    return captures[plan.proofCaptureId]?.uri;
  });
  const [checked, setChecked] = useState<boolean[]>(() =>
    plan ? plan.goals.map((g) => g.status === 'done') : [],
  );
  const [rawOcrJson, setRawOcrJson] = useState<string | undefined>();
  const [scanning, setScanning] = useState(false);

  const sorted = useMemo(
    () => (plan ? [...plan.goals].sort((a, b) => a.position - b.position) : []),
    [plan],
  );

  async function runProofOcr(uri: string) {
    if (!plan) return;
    if (!settings.visionApiKey.trim()) {
      setChecked(plan.goals.map((g) => g.status === 'done'));
      Alert.alert(
        'API key needed',
        'Photo saved. Add a vision key in Settings, then tap “Scan again”, or toggle checkmarks here.',
      );
      return;
    }
    setScanning(true);
    try {
      const goals = sorted.map((g) => g.text);
      const result = await detectProofCheckmarksFromImage({
        imageUri: uri,
        goals,
        provider: settings.visionProvider,
        apiKey: settings.visionApiKey,
      });
      setChecked(result.checked);
      setRawOcrJson(JSON.stringify(result.raw));
      const done = result.checked.filter(Boolean).length;
      Alert.alert('Scan ready', `Detected ${done} of ${goals.length} checked. Review, then confirm.`);
    } catch (e) {
      const msg = e instanceof OcrError || e instanceof Error ? e.message : 'Scan failed';
      Alert.alert('Scan failed', `${msg}\n\nToggle checkmarks manually if needed.`);
    } finally {
      setScanning(false);
    }
  }

  async function addPhoto(source: 'camera' | 'library') {
    const uri = await pickNotebookPhoto(source);
    if (!uri || !plan) return;
    setImageUri(uri);
    await runProofOcr(uri);
  }

  function confirm() {
    if (!plan || !imageUri) {
      Alert.alert('Photo required', 'Upload the checked notebook page first.');
      return;
    }
    try {
      applyProof(date, checked, imageUri, rawOcrJson);
      Alert.alert('Proof saved', 'Today’s list updated from your confirmation.');
    } catch (e) {
      Alert.alert('Could not apply', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  return (
    <Screen style={styles.flex}>
      <BrandMark />
      <ScrollView contentContainerStyle={styles.content}>
        <Title>Proof</Title>
        <Body muted>{formatDisplayDate(date)}</Body>

        {!plan ? (
          <EmptyState
            icon="camera-outline"
            message="No goals for today — nothing to prove yet."
          />
        ) : plan.enforcedAt ? (
          <EmptyState
            icon="lock-closed-outline"
            message="This day is closed. Proof can’t change stakes after midnight."
          />
        ) : (
          <>
            <Body muted>
              Photograph the checked notebook. Review the marks, then confirm.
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
                <Text style={styles.scanningText}>Detecting checkmarks…</Text>
              </View>
            ) : null}

            {imageUri && !scanning ? (
              <View style={styles.rerun}>
                <GhostButton label="Scan again" onPress={() => runProofOcr(imageUri)} />
              </View>
            ) : null}

            {sorted.map((goal, i) => (
              <Pressable
                key={goal.id}
                disabled={scanning}
                onPress={() => {
                  const next = [...checked];
                  next[i] = !next[i];
                  setChecked(next);
                }}
                style={styles.row}
              >
                <View style={[styles.box, checked[i] && styles.boxOn]}>
                  {checked[i] ? <Text style={styles.tick}>✓</Text> : null}
                </View>
                <Text style={styles.goalText}>
                  {goal.position}. {goal.text}
                </Text>
              </Pressable>
            ))}

            <PrimaryButton
              label="Confirm proof"
              onPress={confirm}
              disabled={!imageUri || scanning}
            />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, paddingBottom: 0 },
  content: { paddingBottom: spacing.xl },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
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
  },
  boxOn: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.done,
  },
  tick: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 16,
    color: colors.ink,
  },
  goalText: {
    flex: 1,
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 17,
    color: colors.ink,
  },
});
