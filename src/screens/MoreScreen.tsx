import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Body, BrandMark, Screen, Title } from '../components/ui';
import { colors, spacing } from '../theme';

export type MoreStackParamList = {
  MoreHome: undefined;
  History: undefined;
  Settings: undefined;
};

type Nav = NativeStackNavigationProp<MoreStackParamList, 'MoreHome'>;

export function MoreScreen() {
  const navigation = useNavigation<Nav>();

  return (
    <Screen>
      <BrandMark />
      <View style={styles.pad}>
        <Title>More</Title>
        <Body muted>History, account, and stake settings.</Body>

        <View style={styles.list}>
          <Pressable
            onPress={() => navigation.navigate('History')}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            accessibilityRole="button"
            accessibilityLabel="History"
          >
            <Ionicons name="time-outline" size={22} color={colors.ink} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>History</Text>
              <Text style={styles.rowSub}>Streak, Persely totals, past days</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
          </Pressable>

          <View style={styles.hairline} />

          <Pressable
            onPress={() => navigation.navigate('Settings')}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Ionicons name="settings-outline" size={22} color={colors.ink} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Settings</Text>
              <Text style={styles.rowSub}>Account, reminders, privacy, vision</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: {
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
  },
  list: {
    marginTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowPressed: { opacity: 0.75 },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: {
    fontFamily: 'SourceSans3_700Bold',
    fontSize: 16,
    color: colors.ink,
  },
  rowSub: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: 2,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    marginLeft: 38,
  },
});
