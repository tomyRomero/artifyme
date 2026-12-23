import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Path, Svg } from 'react-native-svg';
import type { Stroke } from '@/api/types';
import { Crayon, CRAYON_WIDTH } from '@/components/canvas/Crayon';
import { useReduceMotion } from '@/hooks/use-accessibility';
import { SUNFLOWERS } from '@/lib/samples';
import { distancesAlong, leanAt, SHEET, tipAt, trackAlong } from '@/lib/scribble';
import { ARTBOARD, strokePath, type Point } from '@/lib/sketch';

const DRAW_MS = 6500;
const CRAYON_SCALE = 2.1;
const CRAYON_HEIGHT = 150;

const lines = SUNFLOWERS.map((stroke) => ({ stroke, length: distancesAlong(pointsOf(stroke)).at(-1)! }));
const tracks = SUNFLOWERS.map((stroke) => trackAlong(pointsOf(stroke), 40));
const lineColors = SUNFLOWERS.map((stroke) => stroke.color);
const crayons = [...new Set(lineColors)];

function pointsOf(stroke: Stroke): Point[] {
  return [...strokePath(stroke).matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
}

// The first frame can come a moment before the start
function lineAt(drawn: number): number {
  'worklet';
  return Math.min(lineColors.length - 1, Math.max(0, Math.floor(drawn * lineColors.length)));
}

// Draws the sample a line at a time while its page shows
export function DrawingSunflowers({ active, width }: { active: boolean; width: number }) {
  const reduceMotion = useReduceMotion();
  const drawn = useSharedValue(0);
  const height = (width * ARTBOARD.height) / ARTBOARD.width;
  const scale = width / ARTBOARD.width;
  const crayonWidth = CRAYON_WIDTH * CRAYON_SCALE * scale;

  useEffect(() => {
    drawn.value = active && !reduceMotion ? 0 : 1;
    if (active && !reduceMotion) {
      drawn.value = withTiming(1, { duration: DRAW_MS, easing: Easing.linear });
    }
  }, [active, reduceMotion, drawn]);

  const tip = useAnimatedStyle(() => {
    const at = drawn.value * tracks.length;
    const line = lineAt(drawn.value);
    const { x, y } = tipAt(tracks[line], at - line);
    return {
      transform: [
        { translateX: x * scale },
        { translateY: y * scale },
        { rotate: `${leanAt((x / ARTBOARD.width) * SHEET.width)}deg` },
      ],
    };
  });

  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Sunflowers in a vase, drawn line by line">
      <Svg width={width} height={height} viewBox={`0 0 ${ARTBOARD.width} ${ARTBOARD.height}`}>
        {lines.map((line, index) => (
          <Line key={index} {...line} index={index} drawn={drawn} />
        ))}
      </Svg>
      <Animated.View style={[styles.crayon, { left: -crayonWidth / 2, width: crayonWidth }, tip]}>
        {crayons.map((color) => (
          <LineCrayon key={color} color={color} drawn={drawn} scale={CRAYON_SCALE * scale} />
        ))}
      </Animated.View>
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface LineProps {
  stroke: Stroke;
  length: number;
  index: number;
  drawn: SharedValue<number>;
}

// Drawn on by moving a gap along the dash pattern
function Line({ stroke, length, index, drawn }: LineProps) {
  const gap = length + stroke.size;
  const line = useAnimatedProps(() => {
    const part = Math.min(1, Math.max(0, drawn.value * lineColors.length - index));
    return { strokeDashoffset: gap * (1 - part), opacity: part > 0 ? 1 : 0 };
  });

  return (
    <AnimatedPath
      animatedProps={line}
      d={strokePath(stroke)}
      stroke={stroke.color}
      strokeWidth={stroke.size}
      strokeDasharray={[gap, gap]}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

// Every color is there from the start, and only the one drawing shows
function LineCrayon({ color, drawn, scale }: { color: string; drawn: SharedValue<number>; scale: number }) {
  const shown = useAnimatedStyle(() => {
    return { opacity: lineColors[lineAt(drawn.value)] === color ? 1 : 0 };
  });

  return (
    <Animated.View testID={`crayon-${color}`} style={[styles.layer, shown]}>
      <Crayon color={color} height={CRAYON_HEIGHT} scale={scale} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  crayon: {
    position: 'absolute',
    top: 0,
    transformOrigin: 'top center',
  },
  layer: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
