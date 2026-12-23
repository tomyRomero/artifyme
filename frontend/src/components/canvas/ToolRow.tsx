import { Pressable, StyleSheet, View } from 'react-native';
import { IconButton, selectedState } from '@/components/ui';
import { BRUSHES, isShape, LINES, useBrush, type Tool } from '@/lib/brush';
import { useHaptics } from '@/lib/haptics';
import { minTouchTarget } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export type ToolMenu = 'shape' | 'eraser';

interface ToolRowProps {
  menu: ToolMenu | null;
  onOpenMenu: (menu: ToolMenu) => void;
}

// How wide each line looks on its button
const DOTS = [6, 11, 18];

export function ToolRow({ menu, onOpenMenu }: ToolRowProps) {
  const { colors } = useTheme();
  const brush = useBrush();
  const haptic = useHaptics();
  const erasing = brush.tool === 'eraser';
  const shape = isShape(brush.tool) ? brush.tool : null;

  const choose = (tool: Tool) => {
    if (tool !== brush.tool) {
      haptic('pick');
      brush.setTool(tool);
    }
  };

  return (
    <View style={styles.row}>
      {BRUSHES.map(({ tool, label }) => (
        <IconButton
          key={tool}
          icon={tool}
          accessibilityLabel={label}
          selected={brush.tool === tool}
          onPress={() => choose(tool)}
        />
      ))}
      <IconButton
        icon={shape ?? 'shape'}
        accessibilityLabel="Shapes"
        selected={shape !== null}
        expanded={menu === 'shape'}
        onPress={() => onOpenMenu('shape')}
      />
      <IconButton
        icon="eraser"
        accessibilityLabel="Eraser"
        accessibilityHint={erasing ? 'Offers to clear the paper' : undefined}
        selected={erasing}
        expanded={menu === 'eraser'}
        onPress={() => (erasing ? onOpenMenu('eraser') : choose('eraser'))}
      />
      <View style={[styles.divider, { backgroundColor: colors.ink }]} />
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
            style={styles.size}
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
  divider: {
    width: 2,
    height: 24,
    borderRadius: 1,
    opacity: 0.4,
  },
  // Closer together than a finger is wide, so their touch areas overlap a little
  size: {
    width: minTouchTarget,
    height: minTouchTarget,
    marginHorizontal: -7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2.5,
    borderRadius: 99,
  },
});
