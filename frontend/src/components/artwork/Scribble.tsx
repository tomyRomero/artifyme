import { useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Defs, Image, Path, Pattern, Svg } from 'react-native-svg';
import { Crayon, CRAYON_WIDTH } from '@/components/canvas/Crayon';
import { useReduceMotion } from '@/hooks/use-accessibility';
import {
  leanAt,
  onPaper,
  restingAt,
  SCRIBBLE_LENGTH,
  SCRIBBLE_THICKNESS,
  scribblePath,
  scribbleTrack,
  SHEET,
  tipAt,
} from '@/lib/scribble';

interface ScribbleProps {
  sketch: ReactNode;
  // The painting so far. Until there is one, the crayon's own color goes on.
  painting: string | ImageRequireSource | null;
  // From 0 to 1, as far as the painter has got
  progress: number;
  // How long it takes to get there from the last progress
  paceMs: number;
  width: number;
  color: string;
  crayon?: boolean;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

const CRAYON_SCALE = 1.25;
const CRAYON_HEIGHT = 170;
// The gaps between the rows close at the end
const CLOSING = 0.9;

export function Scribble({ sketch, painting, progress, paceMs, width, color, crayon = false }: ScribbleProps) {
  const id = useId();
  const reduceMotion = useReduceMotion();
  const target = restingAt(progress);
  const done = useSharedValue(target);
  const height = (width * SHEET.height) / SHEET.width;
  const scale = width / SHEET.width;

  useEffect(() => {
    done.value = reduceMotion ? target : withTiming(target, { duration: paceMs, easing: Easing.linear });
  }, [done, target, paceMs, reduceMotion]);

  // A dash as long as the line, pulled along it
  const line = useAnimatedProps(() => ({ strokeDashoffset: SCRIBBLE_LENGTH * (1 - done.value) + 0.01 }));
  const whole = useAnimatedStyle(() => ({ opacity: Math.max(0, (done.value - CLOSING) / (1 - CLOSING)) }));
  const tip = useAnimatedStyle(() => {
    const { x, y } = tipAt(scribbleTrack, done.value);
    return {
      opacity: done.value > 0 && done.value < 1 ? 1 : 0,
      transform: [{ translateX: onPaper(x) * scale }, { translateY: y * scale }, { rotate: `${leanAt(x)}deg` }],
    };
  });

  return (
    <View style={{ width, height }}>
      {sketch}
      <Svg width={width} height={height} viewBox={`0 0 ${SHEET.width} ${SHEET.height}`} style={styles.layer}>
        {painting && (
          <Defs>
            <Pattern id={id} patternUnits="userSpaceOnUse" width={SHEET.width} height={SHEET.height}>
              <Image href={painting} width={SHEET.width} height={SHEET.height} preserveAspectRatio="none" />
            </Pattern>
          </Defs>
        )}
        <AnimatedPath
          testID="scribble"
          animatedProps={line}
          d={scribblePath}
          fill="none"
          stroke={painting ? `url(#${id})` : color}
          strokeWidth={SCRIBBLE_THICKNESS}
          strokeLinecap="round"
          strokeDasharray={[SCRIBBLE_LENGTH, SCRIBBLE_LENGTH]}
        />
      </Svg>
      {painting && (
        <Animated.Image
          source={typeof painting === 'string' ? { uri: painting } : painting}
          style={[styles.layer, { width, height }, whole]}
          fadeDuration={0}
        />
      )}
      {crayon && (
        <Animated.View
          style={[
            styles.layer,
            { left: (-CRAYON_WIDTH / 2) * CRAYON_SCALE * scale, transformOrigin: 'top center' },
            tip,
          ]}
        >
          <Crayon color={color} height={CRAYON_HEIGHT} scale={CRAYON_SCALE * scale} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
