import { StyleSheet, View } from 'react-native';
import { isFaintOn, trayColors, DEFAULT_COLOR } from '@/lib/swatches';
import { useTheme } from '@/theme/use-theme';
import { Crayon } from './Crayon';

const SHOWN = 144;
// How far down each stands
const TOPS = [28, 10, 34, 0, 22, 8, 32, 16];

// Stands at the bottom of a screen that scrolls, for looks only
export function CrayonRow() {
  const { colors } = useTheme();

  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {trayColors(DEFAULT_COLOR).map((color, index) => (
        <View key={color} style={{ marginTop: TOPS[index] }}>
          <Crayon color={color} height={190} edged={isFaintOn(color, colors.wall)} />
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
    marginHorizontal: -8,
    overflow: 'hidden',
  },
});
