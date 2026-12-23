import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTablet } from '@/hooks/use-room';
import { DEFAULT_COLOR, trayColors } from '@/lib/swatches';
import { gutter } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Crayon, CRAYON_WIDTH } from './Crayon';

const SHOWN = 144;
const GAP = 6;
// How far down each stands
const TOPS = [28, 10, 34, 0, 22, 8, 32, 16];

// Stands at the bottom of a screen that scrolls, for looks only
export function CrayonRow() {
  const { scheme } = useTheme();
  const { width } = useWindowDimensions();
  const tablet = useTablet();
  // Enough to go past both edges
  const across = Math.ceil(width / (CRAYON_WIDTH + GAP));
  const box = trayColors(DEFAULT_COLOR);
  const row = tablet ? Array.from({ length: across }, (_, index) => box[index % box.length]) : box;

  return (
    <View
      style={[styles.row, tablet && styles.edgeToEdge]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {row.map((color, index) => (
        <View key={index} style={{ marginTop: TOPS[(index + Math.floor(index / box.length) * 3) % TOPS.length] }}>
          <Crayon color={color} height={190} edged={scheme === 'dark' && color === DEFAULT_COLOR} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: SHOWN,
    marginTop: 'auto',
    marginHorizontal: gutter - 8,
    overflow: 'hidden',
  },
  edgeToEdge: {
    justifyContent: 'center',
    gap: GAP,
    marginHorizontal: 0,
  },
});
