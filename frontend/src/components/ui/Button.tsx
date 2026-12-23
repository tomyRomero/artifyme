import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { paint, type Palette } from '@/theme/colors';
import { minTouchTarget, radii } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Mark, type MarkName } from './MarkSheet';

export type ButtonVariant = 'primary' | 'secondary' | 'card' | 'paper' | 'yellow' | 'destructive' | 'text' | 'link';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  // Of the words, for a text button that isn't on the wall
  color?: string;
  size?: 'md' | 'lg';
  icon?: IconName;
  mark?: MarkName;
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
    case 'card':
      return { fill: colors.cardLine, text: colors.onCard };
    case 'paper':
      return { fill: paint.paper, text: paint.onPaper };
    case 'yellow':
      return { fill: paint.yellow, text: paint.onPaper };
    case 'destructive':
      return { fill: paint.red, text: paint.paper };
    case 'text':
    case 'link':
      return { fill: 'transparent', text: colors.ink };
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  color,
  size = 'md',
  icon,
  mark,
  loading = false,
  disabled = false,
  accessibilityLabel,
  maxFontSizeMultiplier,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const wallFace = faceOf(variant, colors);
  const face = { fill: wallFace.fill, text: color ?? wallFace.text };
  const inactive = disabled || loading;
  const bare = variant === 'text' || variant === 'link';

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
        bare && styles.text,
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
          {mark && <Mark name={mark} size={26} />}
          <View style={[styles.words, variant === 'link' && [styles.underlined, { borderColor: face.text }]]}>
            <AppText
              variant={bare ? 'strong' : size === 'lg' ? 'button' : 'buttonSmall'}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[styles.label, { color: face.text }]}
            >
              {label}
            </AppText>
          </View>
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
  words: {
    flexShrink: 1,
  },
  label: {
    textAlign: 'center',
  },
  underlined: {
    borderBottomWidth: 2,
    marginBottom: -2,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
