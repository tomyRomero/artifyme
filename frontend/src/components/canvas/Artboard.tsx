import { useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import type { BrushType, Stroke } from '@/api/types';
import { Sheet } from '@/components/ui';
import {
  ARTBOARD,
  endTrail,
  extendTrail,
  fitArtboard,
  shapePath,
  smoothPoint,
  startTrail,
  trailPath,
  type Point,
  type Shape,
  type Size,
  type Trail,
} from '@/lib/sketch';
import { onWeb } from '@/lib/device';
import { paint } from '@/theme/colors';
import { GuideGrid, Sketch, StrokeLayer } from './Sketch';

interface Pen {
  color: string;
  size: number;
  brush: BrushType;
  // The shape a drag draws from corner to corner, while a shape tool is chosen
  shape: Shape | null;
}

interface ArtboardProps {
  strokes: Stroke[];
  pen: Pen;
  grid?: boolean;
  onStroke: (stroke: Stroke) => void;
  onUndo: () => void;
}

interface Recording extends Pen {
  start: Point;
  trail: Trail;
  finger: Point;
  // Past the wobble of a finger held still
  moved: boolean;
}

// In artboard units
const WOBBLE = 20;

function pastWobble(from: Point, to: Point): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) > WOBBLE;
}

const DRAG_TO_DRAW: Record<Shape, string> = {
  line: 'Drag to draw a line',
  rectangle: 'Drag to draw a rectangle',
  ellipse: 'Drag to draw an ellipse',
};

function recorded({ shape, color, size, brush, start, trail, finger }: Recording): Stroke {
  const path = shape ? shapePath(shape, start, finger) : trailPath(trail);
  // A pen is the default, so it isn't written down
  return { path, color, size, ...(brush !== 'pen' && { brush }) };
}

export function Artboard({ strokes, pen, grid = false, onStroke, onUndo }: ArtboardProps) {
  const [space, setSpace] = useState<Size>({ width: 0, height: 0 });
  const board = fitArtboard(space);

  // A ref, so no points are lost when touches arrive faster than renders
  const recording = useRef<Recording | null>(null);
  const [live, setLive] = useState<Stroke | null>(null);
  const secondFinger = useRef(false);
  const drawingTouch = useRef<number | null>(null);
  const undoBlocked = useRef(false);
  // Where each finger came down
  const landed = useRef(new Map<number, Point>());

  // The gesture is created once and reads the latest props from here
  const latest = useRef({ pen, onStroke, onUndo, scale: 0 });
  useLayoutEffect(() => {
    latest.current = { pen, onStroke, onUndo, scale: board.width > 0 ? ARTBOARD.width / board.width : 0 };
  });

  /* eslint-disable react-hooks/refs -- the handlers read the refs on touches, never during render */
  const [gesture] = useState(() => {
    const toArtboard = ({ x, y }: Point): Point => ({ x: x * latest.current.scale, y: y * latest.current.scale });
    const show = (current: Recording | null) => setLive(current && recorded(current));

    const start = (position: Point) => {
      const finger = toArtboard(position);
      recording.current = { ...latest.current.pen, start: finger, trail: startTrail(finger), finger, moved: false };
      show(recording.current);
    };

    const moveTo = (position: Point) => {
      const current = recording.current;
      if (!current) {
        return;
      }
      current.finger = toArtboard(position);
      current.moved ||= pastWobble(current.start, current.finger);
      if (current.shape) {
        show(current);
        return;
      }
      const next = smoothPoint(current.trail.last, current.finger);
      if (next) {
        current.trail = extendTrail(current.trail, next);
        show(current);
      }
    };

    const finish = () => {
      const current = recording.current;
      recording.current = null;
      show(null);
      if (current) {
        latest.current.onStroke(recorded({ ...current, trail: endTrail(current.trail, current.finger) }));
      }
    };

    const draw = Gesture.Pan()
      .minDistance(0)
      .runOnJS(true)
      .onTouchesDown((event) => {
        // iOS reports fingers that land together in one event
        if (event.changedTouches.length === event.numberOfTouches) {
          undoBlocked.current = false;
          landed.current.clear();
        }
        event.changedTouches.forEach((touch) => landed.current.set(touch.id, toArtboard(touch)));
        secondFinger.current = event.numberOfTouches > 1;
        if (!secondFinger.current) {
          drawingTouch.current = event.changedTouches[0].id;
        } else if (recording.current?.moved) {
          // A palm or a stray finger must not end the stroke, or undo when both lift
          undoBlocked.current = true;
        } else if (undoBlocked.current && !recording.current) {
          // The palm still rests there after the last stroke
          drawingTouch.current = event.changedTouches[0].id;
          start(event.changedTouches[0]);
        } else {
          recording.current = null;
          show(null);
        }
      })
      .onBegin((event) => {
        if (secondFinger.current || latest.current.scale === 0) {
          return;
        }
        start(event);
      })
      .onUpdate((event) => {
        // With more fingers down, this is the point between them
        if (event.numberOfPointers > 1) {
          return;
        }
        moveTo(event);
      })
      .onTouchesMove((event) => {
        // Two fingers that move are a pinch, not a tap
        const strayed = event.changedTouches.some((touch) => {
          const start = landed.current.get(touch.id);
          return start && pastWobble(start, toArtboard(touch));
        });
        if (event.numberOfTouches > 1 && strayed) {
          undoBlocked.current = true;
        }
        const finger = event.allTouches.find((touch) => touch.id === drawingTouch.current);
        if (event.numberOfTouches > 1 && finger) {
          moveTo(finger);
        }
      })
      .onTouchesUp((event) => {
        if (event.changedTouches.some((touch) => touch.id === drawingTouch.current)) {
          finish();
        }
      })
      // Also runs when the system cancels the touch, so the stroke is kept
      .onFinalize(() => {
        secondFinger.current = false;
        finish();
      })
      .withTestId('draw');

    const undo = Gesture.Tap()
      .minPointers(2)
      .runOnJS(true)
      .onEnd((_event, success) => {
        if (success && !undoBlocked.current) {
          latest.current.onUndo();
        }
      })
      .withTestId('two-finger-tap');

    return Gesture.Simultaneous(draw, undo);
  });
  /* eslint-enable react-hooks/refs */

  return (
    <View testID="artboard-space" style={styles.space} onLayout={(event) => setSpace(event.nativeEvent.layout)}>
      {board.width > 0 && (
        <GestureDetector gesture={gesture}>
          <Sheet
            testID="artboard"
            style={board}
            accessible
            accessibilityLabel="Drawing canvas"
            accessibilityHint={hintFor(pen.shape)}
            accessibilityValue={{ text: describe(strokes.length) }}
          >
            <Sketch strokes={strokes} width={board.width} height={board.height} />
            {live && <StrokeLayer stroke={live} width={board.width} height={board.height} />}
            {/* Over the stroke being drawn too, so erasing never hides it */}
            {grid && <GuideGrid width={board.width} height={board.height} color={paint.guide} />}
          </Sheet>
        </GestureDetector>
      )}
    </View>
  );
}

function hintFor(shape: Pen['shape']): string {
  if (onWeb()) {
    return shape ? `${DRAG_TO_DRAW[shape]}.` : 'Drag to draw.';
  }
  return `${shape ? DRAG_TO_DRAW[shape] : 'Draw with one finger'}. Tap with two fingers to undo.`;
}

function describe(strokeCount: number): string {
  if (strokeCount === 0) {
    return 'Empty';
  }
  return strokeCount === 1 ? '1 stroke' : `${strokeCount} strokes`;
}

const styles = StyleSheet.create({
  space: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
