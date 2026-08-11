import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../../theme';

type IconProps = {
  size?: number;
  color?: string;
};

export function PokeIcon({ size = 22, color = colors.accent }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Circle cx="32" cy="32" r="30" stroke={color} strokeWidth="2" opacity={0.25} />
      <Path
        d="M20 36c4-10 12-16 20-16 2 0 6 1 8 3"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <Path
        d="M42 18l6 5-7 2"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="26" cy="42" r="5" fill={color} opacity={0.9} />
    </Svg>
  );
}

export function BoostIcon({ size = 28, color = colors.accent }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Path
        d="M32 8l6.5 12.8L53 23.2 42.5 33l2.5 14.8L32 40.8 19 47.8 21.5 33 11 23.2l14.5-2.4L32 8z"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        fill={color}
        fillOpacity={0.15}
      />
    </Svg>
  );
}

export function InviteIcon({ size = 28, color = colors.inkMuted }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Rect x="12" y="18" width="40" height="28" rx="4" stroke={color} strokeWidth="2" />
      <Path d="M12 26h40" stroke={color} strokeWidth="2" />
      <Circle cx="32" cy="38" r="4" fill={color} />
    </Svg>
  );
}

export function FriendsEmptyIcon({ size = 120, color = colors.inkMuted }: IconProps) {
  const h = (size * 80) / 120;
  return (
    <Svg width={size} height={h} viewBox="0 0 120 80" fill="none">
      <Circle cx="48" cy="36" r="14" stroke={color} strokeWidth="2" opacity={0.5} />
      <Circle cx="72" cy="36" r="14" stroke={color} strokeWidth="2" />
      <Path
        d="M28 62c4-10 12-14 20-14s16 4 20 14"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        opacity={0.5}
      />
      <Path
        d="M52 62c4-10 12-14 20-14s16 4 20 14"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PrivacyLockIcon({ size = 20, color = colors.inkMuted }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Rect x="18" y="28" width="28" height="22" rx="3" stroke={color} strokeWidth="2" />
      <Path
        d="M24 28v-4a8 8 0 0116 0v4"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <Circle cx="32" cy="39" r="2.5" fill={color} />
    </Svg>
  );
}

export function PrivacyOpenIcon({ size = 20, color = colors.accent }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Rect x="18" y="28" width="28" height="22" rx="3" stroke={color} strokeWidth="2" />
      <Path
        d="M24 28v-4a8 8 0 0114.5-4.5"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <Circle cx="32" cy="39" r="2.5" fill={color} />
    </Svg>
  );
}

/** Circular progress for 0–6 goals done. */
export function ProgressRing({
  done,
  total = 6,
  size = 36,
  color = colors.done,
  track = colors.line,
}: {
  done: number;
  total?: number;
  size?: number;
  color?: string;
  track?: string;
}) {
  const stroke = 3;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  const offset = c * (1 - pct);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={track}
        strokeWidth={stroke}
        fill="none"
        opacity={0.5}
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${c} ${c}`}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </Svg>
  );
}
