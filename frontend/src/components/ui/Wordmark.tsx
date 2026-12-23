import { Text } from 'react-native';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const NAME = 'ArtifyMe';

interface WordmarkProps {
  size?: 'sm' | 'lg';
}

// One Text element: screen readers would spell out separate letters
export function Wordmark({ size = 'sm' }: WordmarkProps) {
  const { rainbow } = useTheme();
  const fontSize = size === 'lg' ? 40 : 24;

  return (
    <Text
      accessibilityLabel={NAME}
      accessibilityRole="header"
      // The bar it sits in has a fixed height
      maxFontSizeMultiplier={1.2}
      style={{ fontFamily: fonts.signature, fontSize, lineHeight: fontSize * 1.4 }}
    >
      {[...NAME].map((letter, index) => (
        <Text key={index} style={{ color: rainbow[index % rainbow.length] }}>
          {letter}
        </Text>
      ))}
    </Text>
  );
}
