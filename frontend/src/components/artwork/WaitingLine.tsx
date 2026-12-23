import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Crayon } from '@/components/canvas/Crayon';
import { useBeside, useTablet } from '@/hooks/use-room';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';

const PLACE_WIDTH = 50;
const CRAYON_HEIGHT = 190;
const MOST_AHEAD = 7;

// The paintings ahead as white crayons, and this one as the last in the row
export function WaitingLine({ ahead }: { ahead: number }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const tablet = useTablet();
  const beside = useBeside();
  // In from the left edge of a phone. A tablet shows the whole shelf.
  const shown = Math.min(ahead, tablet ? MOST_AHEAD : Math.ceil((width / 2 + 80) / PLACE_WIDTH));
  const own = tablet ? PLACE_WIDTH * shown + 10 : width / 2 + 80;
  const shelf = own + 62;

  return (
    <View
      style={tablet && { width: shelf, alignSelf: beside ? 'flex-start' : 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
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
      <View style={[styles.ledge, { width: shelf, backgroundColor: colors.ink }]} />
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
    borderRadius: 2,
  },
});
