import { Platform, Text, type TextProps, type TextStyle } from 'react-native';
import { type ColorToken } from '@/theme/colors';
import { maxTextScale, typography, type TypeVariant } from '@/theme/type';
import { useTheme } from '@/theme/use-theme';

interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  color?: ColorToken;
}

// Two lines of a heading come out about as long as each other
const balanced: TextProps =
  Platform.OS === 'web'
    ? { style: { textWrap: 'balance' } as TextStyle }
    : { lineBreakStrategyIOS: 'push-out', textBreakStrategy: 'balanced' };
const headings: ReadonlySet<TypeVariant> = new Set(['display', 'title1']);

export function AppText({ variant = 'body', color = 'ink', style, maxFontSizeMultiplier, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const heading = headings.has(variant) ? balanced : undefined;

  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? maxTextScale[variant]}
      {...heading}
      {...rest}
      style={[typography[variant], { color: colors[color] }, heading?.style, style]}
    />
  );
}
