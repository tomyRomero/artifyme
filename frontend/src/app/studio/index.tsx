import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useIsFocused, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Stroke } from '@/api/types';
import { Artboard } from '@/components/canvas/Artboard';
import { ToolRow, type ToolMenu } from '@/components/canvas/ToolRow';
import { Tray } from '@/components/canvas/Tray';
import { Button, IconButton, Menu, MenuDivider, MenuItem, PaperStrip, Screen } from '@/components/ui';
import { useBeside, useTablet } from '@/hooks/use-room';
import { useBackButton } from '@/hooks/use-back-button';
import { isShape, SHAPES, useBrush } from '@/lib/brush';
import { onWeb } from '@/lib/device';
import { useHaptics } from '@/lib/haptics';
import { usePreferences } from '@/lib/preferences';
import { SUNFLOWERS, SUNFLOWERS_WORDS } from '@/lib/samples';
import { useCloseStudio, useOpenPainting, useStudio } from '@/lib/studio';
import { suggestTitle } from '@/lib/title';
import { paint } from '@/theme/colors';

// Rubbing out takes a wider stroke than drawing
const ERASER_SCALE = 3;
// Next to the paper on a wide screen
const TRAY_WIDTH = 236;
const TOOLS_WIDTH = 76;

export default function CanvasScreen() {
  const studio = useStudio();
  const { drawing } = studio;
  const close = useCloseStudio();
  const brush = useBrush();
  const preferences = usePreferences();
  const haptic = useHaptics();
  const { height } = useWindowDimensions();
  const [cleared, setCleared] = useState(false);
  const [menu, setMenu] = useState<ToolMenu | null>(null);
  const erasing = brush.tool === 'eraser';
  const beside = useBeside();
  const tablet = useTablet();
  // A browser shows the box over this screen, and parts of the tray would stick out around it
  const boxOpen = usePathname() === '/palette' && onWeb() && tablet;
  const insets = useSafeAreaInsets();
  const trayHeight = Math.round(Math.min(224, Math.max(170, height * 0.256)));

  useOpenPainting();
  useBackButton(close, useIsFocused());

  const draw = (stroke: Stroke) => {
    drawing.draw(stroke);
    setCleared(false);
  };

  const undo = () => {
    if (!drawing.canUndo) {
      return;
    }
    drawing.undo();
    setCleared(false);
    haptic('undo');
    AccessibilityInfo.announceForAccessibility('Undone');
  };

  const undoWithTwoFingers = () => {
    undo();
    preferences.dismissUndoTip();
  };

  const redo = () => {
    drawing.redo();
    setCleared(false);
    haptic('undo');
    AccessibilityInfo.announceForAccessibility('Redone');
  };

  const clear = () => {
    drawing.clear();
    setCleared(true);
    haptic('clear');
  };

  const drawSample = () => {
    SUNFLOWERS.forEach(drawing.draw);
    if (studio.words.description === '') {
      studio.setWords({ ...studio.words, description: SUNFLOWERS_WORDS, title: suggestTitle(SUNFLOWERS_WORDS) });
    }
    haptic('pick');
    AccessibilityInfo.announceForAccessibility('Sunflowers drawn. Go to Next to describe them.');
  };

  const pickFromMenu = (action: () => void) => () => {
    setMenu(null);
    action();
  };

  // Before the first line of a new drawing
  const offerSample =
    studio.artwork === null && drawing.loaded && !drawing.canUndo && !drawing.canRedo && drawing.paths.length === 0;
  const showUndoTip = !onWeb() && preferences.loaded && !preferences.undoTipSeen && drawing.canUndo && !cleared;

  return (
    <Screen
      title="Draw"
      wall="draw"
      wide
      padded={false}
      over={
        menu !== null && (
          <Menu
            onClose={() => setMenu(null)}
            style={beside ? styles.menuBeside : [styles.menu, { bottom: trayHeight + 52 }]}
          >
            {menu === 'eraser' ? (
              <MenuItem icon="bin" label="Clear the paper" destructive onPress={pickFromMenu(clear)} />
            ) : (
              <>
                {SHAPES.map(({ tool, label }) => (
                  <MenuItem
                    key={tool}
                    icon={tool}
                    label={label}
                    selected={brush.tool === tool}
                    onPress={pickFromMenu(() => {
                      haptic('pick');
                      brush.setTool(tool);
                    })}
                  />
                ))}
                <MenuDivider />
                <MenuItem
                  icon="grid"
                  label="Guide grid"
                  selected={preferences.grid}
                  onPress={pickFromMenu(() => preferences.setGrid(!preferences.grid))}
                />
              </>
            )}
          </Menu>
        )
      }
    >
      <View pointerEvents="box-none" style={[styles.header, beside && styles.headerOver]}>
        <IconButton icon="close" accessibilityLabel="Close" onPress={close} />
        <View style={styles.space} />
        <IconButton icon="undo" accessibilityLabel="Undo" onPress={undo} disabled={!drawing.canUndo} />
        <IconButton icon="redo" accessibilityLabel="Redo" onPress={redo} disabled={!drawing.canRedo} />
        <View style={beside ? styles.gap : styles.space} />
        {/* Capped so it fits beside the icons */}
        <Button
          label="Next"
          onPress={() => router.push(studio.address('describe'))}
          disabled={drawing.paths.length === 0}
          maxFontSizeMultiplier={2}
          style={styles.next}
        />
      </View>

      <View style={[styles.board, beside && [styles.boardBeside, { marginBottom: insets.bottom + 16 }]]}>
        <Artboard
          strokes={drawing.paths}
          pen={{
            color: erasing ? paint.paper : brush.color,
            size: erasing ? brush.size * ERASER_SCALE : brush.size,
            brush: brush.tool === 'pencil' || brush.tool === 'marker' ? brush.tool : 'pen',
            shape: isShape(brush.tool) ? brush.tool : null,
          }}
          grid={preferences.grid}
          onStroke={draw}
          onUndo={undoWithTwoFingers}
        />
        <View style={styles.strip} pointerEvents="box-none">
          {cleared && (
            <PaperStrip
              message="Paper cleared"
              action={{ label: 'Undo', onPress: undo }}
              onHide={() => setCleared(false)}
            />
          )}
          {offerSample && (
            <Button
              variant="link"
              color={paint.onPaper}
              label="Start from a sample"
              onPress={drawSample}
              style={styles.sample}
            />
          )}
          {showUndoTip && <PaperStrip message="Tap with two fingers to undo" onHide={preferences.dismissUndoTip} />}
        </View>
      </View>

      <View style={[beside && [styles.right, styles.tools], boxOpen && styles.hidden]}>
        <ToolRow menu={menu} onOpenMenu={setMenu} upright={beside} />
      </View>
      <View
        style={[
          beside ? [styles.right, styles.traySideways] : [styles.tray, { height: trayHeight }],
          boxOpen && styles.hidden,
        ]}
      >
        <Tray
          color={brush.color}
          onPick={brush.pickColor}
          onOpenColors={() => router.push('/palette')}
          sideways={beside}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingLeft: 12,
    paddingRight: 16,
  },
  // The paper reaches up beside it
  headerOver: {
    position: 'absolute',
    zIndex: 1,
    left: 0,
    right: 0,
    top: 0,
  },
  space: {
    flex: 1,
  },
  gap: {
    width: 12,
  },
  next: {
    marginLeft: 8,
  },
  board: {
    flex: 1,
    marginVertical: 12,
    marginHorizontal: 16,
  },
  boardBeside: {
    marginLeft: 72,
    marginRight: TRAY_WIDTH + TOOLS_WIDTH,
  },
  hidden: {
    opacity: 0,
  },
  tray: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  right: {
    position: 'absolute',
    top: 72,
    bottom: 24,
    justifyContent: 'center',
  },
  tools: {
    right: TRAY_WIDTH,
    width: TOOLS_WIDTH,
  },
  traySideways: {
    right: 0,
    width: TRAY_WIDTH,
    overflow: 'hidden',
  },
  strip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
  },
  sample: {
    alignSelf: 'center',
  },
  menu: {
    alignSelf: 'center',
  },
  menuBeside: {
    top: '32%',
    right: TRAY_WIDTH + TOOLS_WIDTH,
  },
});
