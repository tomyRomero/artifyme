import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Crayon } from '@/components/canvas/Crayon';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';

const PLACE_WIDTH = 50;
const CRAYON_HEIGHT = 190;

// The paintings ahead as white crayons, and this one as the last in the row
export function WaitingLine({ ahead }: { ahead: number }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const own = width / 2 + 80;
  const shown = Math.min(ahead, Math.ceil(own / PLACE_WIDTH));

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={styles.row}>
        {Array.from({ length: shown }, (_, index) => (
          <View key={index} style={[styles.crayon, styles.ahead, { left: own - PLACE_WIDTH * (index + 1) }]}>
            <Crayon color={paint.paper} height={CRAYON_HEIGHT} />
          </View>
        ))}
        <View style={[styles.crayon, { left: own }]}>
          <Crayon color={paint.crayon} height={CRAYON_HEIGHT} selected />
        </View>
      </View>
      <View style={[styles.ledge, { width: own + 62, backgroundColor: colors.ink }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 112,
    overflow: 'hidden',
  },
  crayon: {
    position: 'absolute',
    top: 10,
  },
  ahead: {
    opacity: 0.5,
  },
  ledge: {
    height: 4,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
});
