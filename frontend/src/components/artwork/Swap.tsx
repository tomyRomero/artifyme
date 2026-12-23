import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import SignedImage from '@/components/shared/SignedImage';
import { Sheet } from '@/components/ui';
import { useReduceMotion } from '@/hooks/use-accessibility';

interface SwapProps {
  sketchUrl: string | null;
  paintingUrl: string | null;
  // Of a 402 point wide screen
  scale: number;
}

interface Pose {
  x: number;
  y: number;
  turn: number;
}

const DURATION_MS = 640;
// They part, change which one is in front, then come back
const PARTED_AT = 0.45;
const part = Easing.bezierFn(0.4, 0, 0.5, 1);
const meet = Easing.bezierFn(0.3, 0, 0.2, 1);

const BACK: Pose = { x: 22, y: 10, turn: -4 };
const FRONT: Pose = { x: 114, y: 99, turn: 2 };
const PARTED_LEFT: Pose = { x: -122, y: 48, turn: -7 };
const PARTED_RIGHT: Pose = { x: 160, y: 64, turn: 6 };

export const STAGE = { width: 402, height: 530 };
const SHEET = { width: 262, height: 393 };

// The sketch and its painting, one over the other. A tap brings the other one to the front.
export function Swap({ sketchUrl, paintingUrl, scale }: SwapProps) {
  const reduceMotion = useReduceMotion();
  const [sketchInFront, setSketchInFront] = useState(false);
  // How many times they have swapped, and how far they are into the next one
  const swaps = useSharedValue(0);
  const [taps, setTaps] = useState(0);

  const swap = () => {
    const next = taps + 1;
    setTaps(next);
    setSketchInFront(!sketchInFront);
    swaps.value = reduceMotion ? next : withTiming(next, { duration: DURATION_MS, easing: Easing.linear });
    AccessibilityInfo.announceForAccessibility(sketchInFront ? 'The painting is in front' : 'The sketch is in front');
  };

  return (
    <Pressable
      onPress={swap}
      accessibilityRole="button"
      accessibilityLabel={sketchInFront ? 'Bring the painting to the front' : 'Bring the sketch to the front'}
      style={{ width: STAGE.width * scale, height: STAGE.height * scale }}
    >
      <SwapSheet url={sketchUrl} startsBehind swaps={swaps} scale={scale} />
      <SwapSheet url={paintingUrl} startsBehind={false} swaps={swaps} scale={scale} />
    </Pressable>
  );
}

interface SwapSheetProps {
  url: string | null;
  startsBehind: boolean;
  swaps: SharedValue<number>;
  scale: number;
}

function SwapSheet({ url, startsBehind, swaps, scale }: SwapSheetProps) {
  const pose = useAnimatedStyle(() => {
    const done = Math.floor(swaps.value);
    const at = swaps.value - done;
    const behind = done % 2 === 0 ? startsBehind : !startsBehind;
    const parted = behind ? PARTED_LEFT : PARTED_RIGHT;
    const parting = at < PARTED_AT;
    const from = parting ? (behind ? BACK : FRONT) : parted;
    const to = parting ? parted : behind ? FRONT : BACK;
    const moved = parting ? part(at / PARTED_AT) : meet((at - PARTED_AT) / (1 - PARTED_AT));
    const between = (a: number, b: number) => a + (b - a) * moved;

    return {
      zIndex: behind === parting ? 1 : 2,
      transform: [
        { translateX: between(from.x, to.x) * scale },
        { translateY: between(from.y, to.y) * scale },
        { rotate: `${between(from.turn, to.turn)}deg` },
      ],
    };
  });

  return (
    <Animated.View style={[styles.sheet, pose]}>
      <Sheet margin={8 * scale} style={{ width: SHEET.width * scale, height: SHEET.height * scale }}>
        <SignedImage url={url} style={styles.image} />
      </Sheet>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  image: {
    flex: 1,
  },
});
