import { useImperativeHandle, useRef, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import type { Stroke } from '@/api/types';
import { ARTBOARD } from '@/lib/sketch';
import { Sketch } from './Sketch';

export interface SketchCapture {
  capture: () => Promise<string>;
}

interface SketchExportProps {
  strokes: Stroke[];
  ref: Ref<SketchCapture>;
}

// Rendered offscreen at the model's pixel size and captured as the generation's input
export function SketchExport({ strokes, ref }: SketchExportProps) {
  const view = useRef<View>(null);
  const density = PixelRatio.get();
  const points = { width: ARTBOARD.width / density, height: ARTBOARD.height / density };
  // Without a size, iOS and browsers round the view up. iOS takes the size in points, the others in pixels.
  const exactSize = Platform.OS === 'ios' ? points : ARTBOARD;
  useImperativeHandle(ref, () => ({
    capture: () => captureRef(view, { format: 'png', result: 'data-uri', ...exactSize }),
  }));

  return (
    <View
      ref={view}
      collapsable={false}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.offscreen, points]}
    >
      {/* Svg cuts a size in points down to a whole number, which leaves an empty edge */}
      <Sketch strokes={strokes} width="100%" height="100%" />
    </View>
  );
}

const styles = StyleSheet.create({
  // Offscreen and not hidden, because a transparent view captures as blank
  offscreen: {
    position: 'absolute',
    left: -10_000,
    top: 0,
  },
});
