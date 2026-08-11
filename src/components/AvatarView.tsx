import { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { publicAvatarUrl } from '../services/avatar';

export function AvatarView({
  avatarPath,
  name,
  size = 36,
}: {
  avatarPath?: string | null;
  name: string;
  size?: number;
}) {
  const uri = useMemo(() => publicAvatarUrl(avatarPath), [avatarPath]);
  const monogram = name.trim().slice(0, 1).toUpperCase() || '?';
  const radius = size / 2;

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: colors.accentSoft,
        }}
        resizeMode="cover"
        accessibilityLabel={`${name} avatar`}
      />
    );
  }

  return (
    <View
      style={[
        styles.mono,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
      ]}
    >
      <Text style={[styles.monoText, { fontSize: Math.max(14, size * 0.4) }]}>{monogram}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mono: {
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monoText: {
    fontFamily: 'Fraunces_600SemiBold',
    color: colors.ink,
  },
});
