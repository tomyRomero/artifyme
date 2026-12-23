import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '@/hooks/use-accessibility';
import { nativeDriver } from '@/theme/motion';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

interface ProgressBarProps {
  // 0 to 1, or undefined for an indeterminate sweep
  progress?: number;
  accessibilityLabel: string;
}

const HEIGHT = 12;
const SWEEP = 0.35;

export function ProgressBar({ progress, accessibilityLabel }: ProgressBarProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [sweep] = useState(() => new Animated.Value(0));
  const known = progress !== undefined;
  const sweeping = !known && !reduceMotion;

  useEffect(() => {
    if (!sweeping) {
      return;
    }
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: nativeDriver,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      sweep.setValue(0);
    };
  }, [sweeping, sweep]);

  const share = known ? Math.min(1, Math.max(0, progress)) : sweeping ? SWEEP : 1;
  const fillWidth = width * share;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={known ? { min: 0, max: 100, now: Math.round(share * 100) } : undefined}
      onLayout={(event) => setWidth(Math.max(0, event.nativeEvent.layout.width - 2 * 2))}
      style={[styles.track, { backgroundColor: colors.buttonQuiet, borderColor: colors.ink }]}
    >
      {/* A new view once the sweep stops: the native driver leaves its last offset on the old one */}
      <Animated.View
        key={sweeping ? 'sweeping' : 'filling'}
        testID="progress-fill"
        style={[
          styles.fill,
          { width: fillWidth },
          // With Reduce Motion an indeterminate bar holds still
          !known && !sweeping && styles.waiting,
          sweeping && {
            transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-fillWidth, width] }) }],
          },
        ]}
      >
        <View style={[styles.solid, { backgroundColor: colors.button }]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: HEIGHT + 2 * 2,
    borderWidth: 2,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: HEIGHT,
    overflow: 'hidden',
    borderRadius: radii.full,
  },
  waiting: {
    opacity: 0.35,
  },
  solid: {
    flex: 1,
  },
});
