import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { paint, type Palette } from '@/theme/colors';
import { minTouchTarget, radii } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'paper' | 'yellow' | 'destructive' | 'text';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  maxFontSizeMultiplier?: number;
  style?: StyleProp<ViewStyle>;
}

function faceOf(variant: ButtonVariant, colors: Palette): { fill: string; text: string } {
  switch (variant) {
    case 'primary':
      return { fill: colors.button, text: colors.onButton };
    case 'secondary':
      return { fill: colors.buttonQuiet, text: colors.ink };
    case 'paper':
      return { fill: paint.paper, text: paint.onPaper };
    case 'yellow':
      return { fill: paint.yellow, text: paint.onPaper };
    case 'destructive':
      return { fill: paint.red, text: paint.paper };
    case 'text':
      return { fill: 'transparent', text: colors.ink };
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  accessibilityLabel,
  maxFontSizeMultiplier,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const face = faceOf(variant, colors);
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      aria-disabled={inactive}
      aria-busy={loading}
      style={({ pressed }) => [
        styles.button,
        size === 'lg' ? styles.large : styles.medium,
        variant === 'text' && styles.text,
        { backgroundColor: face.fill },
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={face.text} />
      ) : (
        <>
          {icon && <Icon name={icon} color={face.text} />}
          <AppText
            variant={variant === 'text' ? 'strong' : size === 'lg' ? 'button' : 'buttonSmall'}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[styles.label, { color: face.text }, variant === 'text' && styles.underlined]}
          >
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: radii.button,
  },
  medium: {
    minHeight: minTouchTarget,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  large: {
    minHeight: 56,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  text: {
    paddingHorizontal: 8,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
  underlined: {
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
