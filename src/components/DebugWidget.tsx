import { StyleSheet, Text, View } from 'react-native';
import { GhostButton } from './ui';
import { colors, spacing } from '../theme';

export function DebugWidget({
  visible,
  onCheckAll,
  onUncheckAll,
}: {
  visible: boolean;
  onCheckAll: () => void;
  onUncheckAll: () => void;
}) {
  if (!visible) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Debug</Text>
      <View style={styles.row}>
        <View style={styles.flex}>
          <GhostButton label="Check all" onPress={onCheckAll} />
        </View>
        <View style={styles.flex}>
          <GhostButton label="Uncheck all" onPress={onUncheckAll} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.debug,
    borderStyle: 'dashed',
    backgroundColor: colors.mist,
    gap: spacing.sm,
  },
  label: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.debug,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
