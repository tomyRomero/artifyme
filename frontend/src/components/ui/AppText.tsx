import { Text, type TextProps, type TextStyle } from 'react-native';
import { onWeb } from '@/lib/device';
import { type ColorToken } from '@/theme/colors';
import { maxTextScale, typography, type TypeVariant } from '@/theme/type';
import { useTheme } from '@/theme/use-theme';

interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  color?: ColorToken;
  // Lines about as long as each other, as headings have them
  balanced?: boolean;
}

const evenLines: TextProps = onWeb()
  ? { style: { textWrap: 'balance' } as TextStyle }
  : { lineBreakStrategyIOS: 'push-out', textBreakStrategy: 'balanced' };
const headings: ReadonlySet<TypeVariant> = new Set(['display', 'title1']);

export function AppText({
  variant = 'body',
  color = 'ink',
  balanced = headings.has(variant),
  style,
  maxFontSizeMultiplier,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  const even = balanced ? evenLines : undefined;

  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? maxTextScale[variant]}
      {...even}
      {...rest}
      style={[typography[variant], { color: colors[color] }, even?.style, style]}
    />
  );
}
