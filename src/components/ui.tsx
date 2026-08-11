import type { ComponentProps, ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { colors, spacing } from '../theme';

export function BrandMark() {
  return (
    <View style={styles.brandWrap}>
      <Text style={styles.brand}>Goal Notebook</Text>
      <Text style={styles.brandSub}>six goals · Budapest midnight</Text>
    </View>
  );
}

export function Screen({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.screen, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Body({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && styles.muted]}>{children}</Text>;
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.primaryBtn,
        disabled && styles.btnDisabled,
        pressed && !disabled && styles.btnPressed,
      ]}
    >
      <Text style={styles.primaryBtnText}>{label}</Text>
    </Pressable>
  );
}

export function GhostButton({
  label,
  onPress,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.ghostBtn,
        style,
        disabled && styles.btnDisabled,
        pressed && !disabled && styles.btnPressed,
      ]}
    >
      <Text style={styles.ghostBtnText}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconBtn,
        disabled && styles.btnDisabled,
        pressed && !disabled && styles.btnPressed,
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.ink} />
      <Text style={styles.iconBtnText}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({
  icon,
  message,
  actionLabel,
  onAction,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={36} color={colors.accent} />
      <Text style={styles.emptyMessage}>{message}</Text>
      {actionLabel && onAction ? (
        <PrimaryButton label={actionLabel} onPress={onAction} />
      ) : null}
    </View>
  );
}

export function Field(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.inkMuted}
      {...props}
      style={[styles.field, props.style]}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  brandWrap: {
    marginBottom: spacing.md,
  },
  brand: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  brandSub: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: 2,
  },
  title: {
    fontFamily: 'Fraunces_600SemiBold',
    fontSize: 22,
    color: colors.ink,
    marginBottom: spacing.xs,
  },
  body: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  muted: {
    color: colors.inkMuted,
  },
  primaryBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    borderRadius: 2,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontFamily: 'SourceSans3_600SemiBold',
    color: colors.mist,
    fontSize: 16,
  },
  ghostBtn: {
    borderWidth: 1,
    borderColor: colors.ink,
    paddingVertical: 12,
    paddingHorizontal: spacing.lg,
    borderRadius: 2,
    alignItems: 'center',
  },
  ghostBtnText: {
    fontFamily: 'SourceSans3_600SemiBold',
    color: colors.ink,
    fontSize: 15,
  },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.ink,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    borderRadius: 2,
  },
  iconBtnText: {
    fontFamily: 'SourceSans3_600SemiBold',
    color: colors.ink,
    fontSize: 15,
  },
  empty: {
    marginTop: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.mist,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  emptyMessage: {
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  btnDisabled: {
    opacity: 0.4,
  },
  btnPressed: {
    opacity: 0.85,
  },
  field: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: 10,
    fontFamily: 'SourceSans3_400Regular',
    fontSize: 17,
    color: colors.ink,
    marginBottom: spacing.sm,
  },
});
