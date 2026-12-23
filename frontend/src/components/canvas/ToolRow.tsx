import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { IconButton, selectedState } from '@/components/ui';
import { BRUSHES, isShape, LINES, useBrush, type Tool } from '@/lib/brush';
import { useHaptics } from '@/lib/haptics';
import { minTouchTarget } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type ToolMenu = 'shape' | 'eraser';

interface ToolRowProps {
  menu: ToolMenu | null;
  onOpenMenu: (menu: ToolMenu) => void;
  // From top to bottom, next to the paper
  upright?: boolean;
}

// How wide each line looks on its button
const DOTS = [6, 11, 18];
// Five tools, the divider and three sizes, with the margins
const ROW_WIDTH = 344;

export function ToolRow({ menu, onOpenMenu, upright = false }: ToolRowProps) {
  const { colors } = useTheme();
  const brush = useBrush();
  const haptic = useHaptics();
  const erasing = brush.tool === 'eraser';
  const shape = isShape(brush.tool) ? brush.tool : null;
  // On the narrowest phones the touch areas overlap a little, and stay as large
  const { width } = useWindowDimensions();
  const closer = !upright && width < ROW_WIDTH && { marginHorizontal: (width - ROW_WIDTH) / 10 };

  const choose = (tool: Tool) => {
    if (tool !== brush.tool) {
      haptic('pick');
      brush.setTool(tool);
    }
  };

  return (
    <View style={upright ? styles.column : styles.row}>
      {BRUSHES.map(({ tool, label }) => (
        <IconButton
          key={tool}
          icon={tool}
          accessibilityLabel={label}
          selected={brush.tool === tool}
          style={closer}
          onPress={() => choose(tool)}
        />
      ))}
      <IconButton
        icon={shape ?? 'shape'}
        accessibilityLabel="Shapes"
        selected={shape !== null}
        style={closer}
        expanded={menu === 'shape'}
        onPress={() => onOpenMenu('shape')}
      />
      <IconButton
        icon="eraser"
        accessibilityLabel="Eraser"
        accessibilityHint={erasing ? 'Offers to clear the paper' : undefined}
        selected={erasing}
        style={closer}
        expanded={menu === 'eraser'}
        onPress={() => (erasing ? onOpenMenu('eraser') : choose('eraser'))}
      />
      <View style={[styles.divider, upright && styles.dividerAcross, { backgroundColor: colors.ink }]} />
      {LINES.map(({ size, label }, index) => {
        const selected = size === brush.size;
        const dot = DOTS[index];
        return (
          <Pressable
            key={size}
            onPress={() => {
              if (!selected) {
                haptic('pick');
                brush.setSize(size);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={label}
            {...selectedState(selected)}
            style={[styles.size, upright ? styles.closerDown : styles.closerAcross]}
          >
            {selected && (
              <View
                style={[styles.ring, { width: dot + 13, height: dot + 13, borderColor: colors.ink }]}
                testID="chosen-size"
              />
            )}
            <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: colors.ink }} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  column: {
    flex: 1,
    maxHeight: 640,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divider: {
    width: 2,
    height: 24,
    borderRadius: 1,
    opacity: 0.4,
  },
  dividerAcross: {
    width: 24,
    height: 2,
  },
  // Closer together than a finger is wide, so their touch areas overlap a little
  closerAcross: {
    marginHorizontal: -7,
  },
  closerDown: {
    marginVertical: -7,
  },
  size: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2.5,
    borderRadius: 99,
  },
});
