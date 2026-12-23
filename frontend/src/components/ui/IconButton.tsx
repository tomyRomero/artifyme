import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { paint, type ColorToken } from '@/theme/colors';
import { minTouchTarget, radii } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { selectedState } from './selected';

interface IconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  variant?: 'bare' | 'glass';
  color?: ColorToken;
  size?: number;
  disabled?: boolean;
  // For a toggle, or one of a set
  selected?: boolean;
  // For one that opens a menu
  expanded?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  icon,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  variant = 'bare',
  color = 'ink',
  size = 24,
  disabled = false,
  selected,
  expanded,
  style,
}: IconButtonProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      aria-disabled={disabled}
      aria-expanded={expanded}
      {...selectedState(selected)}
      style={({ pressed }) => [
        styles.button,
        selected && styles.selected,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {variant === 'glass' && <Glass style={styles.glass} />}
      {/* In a view of its own, or a browser draws it under the glass */}
      <View>
        <Icon name={icon} size={size} color={selected ? paint.onPaper : colors[color]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: minTouchTarget,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
  },
  selected: {
    backgroundColor: paint.paper,
  },
  glass: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.full,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.35,
  },
});
