import { type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useTheme } from '@/theme/use-theme';

interface GlassProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

// The system's own glass where it has it, a see-through sheet elsewhere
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
        styles.sheet,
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

const styles = StyleSheet.create({
  sheet: {
    ...(Platform.OS === 'web' && ({ backdropFilter: 'blur(18px) saturate(1.7)' } as ViewStyle)),
  },
});
