import { type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useTheme } from '@/theme/use-theme';

interface GlassProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

// The system's own glass where it has it, a solid sheet of its color elsewhere
export function Glass({ children, style }: GlassProps) {
  const { scheme, colors } = useTheme();

  if (isLiquidGlassAvailable()) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={scheme} tintColor={colors.glass} style={style}>
        {children}
      </GlassView>
    );
  }
  return (
    <View
      style={[
        {
          backgroundColor: colors.glass,
          boxShadow: `inset 0 0 0 0.5px ${colors.glassEdge}, inset 0 1px 0 ${colors.glassEdge}`,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
