import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { Stroke } from '@/api/types';
import { Artboard } from '@/components/canvas/Artboard';
import { Toolbar } from '@/components/canvas/Toolbar';
import { Banner, Button, IconButton, Screen, PaperStrip } from '@/components/ui';
import { isShape, useBrush } from '@/lib/brush';
import { useHaptics } from '@/lib/haptics';
import { usePreferences } from '@/lib/preferences';
import { ARTBOARD } from '@/lib/sketch';
import { useCloseStudio, useOpenPainting, useStudio } from '@/lib/studio';
import { paint } from '@/theme/colors';
import { spacing } from '@/theme/tokens';

export default function CanvasScreen() {
  const studio = useStudio();
  const { drawing } = studio;
  const close = useCloseStudio();
  const brush = useBrush();
  const preferences = usePreferences();
  const haptic = useHaptics();
  const [scale, setScale] = useState(0);
  const [cleared, setCleared] = useState<number | null>(null);

  useOpenPainting();

  const draw = (stroke: Stroke) => {
    drawing.draw(stroke);
    setCleared(null);
  };

  const undo = () => {
    if (!drawing.canUndo) {
      return;
    }
    drawing.undo();
    setCleared(null);
    haptic('undo');
    AccessibilityInfo.announceForAccessibility('Undone');
  };

  const undoWithTwoFingers = () => {
    undo();
    preferences.dismissUndoTip();
  };

  const redo = () => {
    drawing.redo();
    setCleared(null);
    haptic('undo');
    AccessibilityInfo.announceForAccessibility('Redone');
  };

  const clear = () => {
    drawing.clear();
    setCleared(Date.now());
    haptic('clear');
  };

  return (
    <Screen wall="draw" edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="close" accessibilityLabel="Close" onPress={close} />
        <IconButton
          icon="bin"
          accessibilityLabel="Clear canvas"
          onPress={clear}
          disabled={drawing.paths.length === 0}
        />
        <IconButton icon="undo" accessibilityLabel="Undo" onPress={undo} disabled={!drawing.canUndo} />
        <IconButton icon="redo" accessibilityLabel="Redo" onPress={redo} disabled={!drawing.canRedo} />
        <IconButton
          icon={preferences.grid ? 'grid' : 'grid'}
          accessibilityLabel="Guide grid"
          selected={preferences.grid}
          onPress={() => preferences.setGrid(!preferences.grid)}
        />
        <View style={styles.spacer} />
        {/* Capped so it fits beside the icons */}
        <Button
          label="Next"
          onPress={() => router.push(studio.address('describe'))}
          disabled={drawing.paths.length === 0}
          maxFontSizeMultiplier={2}
        />
      </View>

      {preferences.loaded && !preferences.undoTipSeen && (
        <View style={styles.tip}>
          <Banner
            tone="info"
            message="Tip: tap with two fingers to undo."
            action={{ label: 'Got it', onPress: preferences.dismissUndoTip }}
          />
        </View>
      )}

      <View style={styles.board}>
        <Artboard
          strokes={drawing.paths}
          pen={{
            color: brush.tool === 'eraser' ? paint.paper : brush.color,
            size: brush.size,
            brush: brush.tool === 'pencil' || brush.tool === 'marker' ? brush.tool : 'pen',
            shape: isShape(brush.tool) ? brush.tool : null,
          }}
          grid={preferences.grid}
          onStroke={draw}
          onUndo={undoWithTwoFingers}
          onResize={(board) => setScale(board.width / ARTBOARD.width)}
        />
        {cleared !== null && (
          <View style={styles.toast}>
            <PaperStrip
              key={cleared}
              message="Canvas cleared"
              action={{ label: 'Undo', onPress: undo }}
              onHide={() => setCleared(null)}
            />
          </View>
        )}
      </View>

      <Toolbar scale={scale} onOpenColors={() => router.push('/palette')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingVertical: spacing.sm,
  },
  spacer: {
    flex: 1,
  },
  tip: {
    marginBottom: spacing.md,
  },
  board: {
    flex: 1,
    marginBottom: spacing.md,
  },
  toast: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.md,
  },
});
