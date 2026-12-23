import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, IconButton, selectedState } from '@/components/ui';
import { colorName, swatches } from '@/lib/swatches';
import { paint } from '@/theme/colors';
import { minTouchTarget } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Crayon } from './Crayon';

interface ColorBoxProps {
  color: string;
  recent: string[];
  onPick: (color: string) => void;
  onClose: () => void;
}

const PER_SHELF = 6;
const RECENT_SHOWN = 4;
const SHELF_HEIGHT = 118;
const CRAYON_HEIGHT = 104;
const PICKED_HEIGHT = 118;

export function ColorBox({ color, recent, onPick, onClose }: ColorBoxProps) {
  const { colors } = useTheme();
  const shelves = Array.from({ length: swatches.length / PER_SHELF }, (_, shelf) =>
    swatches.slice(shelf * PER_SHELF, (shelf + 1) * PER_SHELF),
  );
  const backs = [colors.box, colors.box, colors.boxMiddle];
  const others = recent.filter((used) => used !== color).slice(0, RECENT_SHOWN);

  return (
    <View style={{ backgroundColor: colors.box }}>
      <View style={styles.header}>
        <AppText variant="title1" color="onBox" accessibilityRole="header" style={styles.name}>
          {colorName(color)}
        </AppText>
        <IconButton
          icon="close"
          color="onBox"
          accessibilityLabel="Close the colors"
          onPress={onClose}
          style={styles.close}
        />
      </View>
      <View style={styles.recent}>
        {others.length > 0 && (
          <>
            <AppText variant="label" color="onBox">
              Recent
            </AppText>
            <View style={styles.swatches}>
              {others.map((used) => (
                <Pressable
                  key={used}
                  onPress={() => onPick(used)}
                  accessibilityRole="button"
                  accessibilityLabel={`${colorName(used)}, used before`}
                  style={styles.swatchArea}
                >
                  <View style={[styles.swatch, { backgroundColor: used }]} />
                </Pressable>
              ))}
            </View>
          </>
        )}
      </View>
      {shelves.map((shelf, index) => (
        <View key={index} style={[styles.shelf, { backgroundColor: backs[index] }, index > 0 && styles.ledge]}>
          {shelf.map((swatch) => {
            const picked = swatch.color === color;
            return (
              <Pressable
                key={swatch.color}
                onPress={() => onPick(swatch.color)}
                accessibilityRole="button"
                accessibilityLabel={swatch.name}
                {...selectedState(picked)}
                style={[styles.crayon, { paddingTop: picked ? 4 : 18 }]}
              >
                <Crayon color={swatch.color} height={picked ? PICKED_HEIGHT : CRAYON_HEIGHT} selected={picked} edged />
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={[styles.front, styles.ledge, { backgroundColor: colors.boxFront }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 18,
    paddingLeft: 24,
    paddingRight: 16,
  },
  name: {
    flex: 1,
  },
  close: {
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  recent: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 24,
  },
  swatches: {
    flexDirection: 'row',
  },
  swatchArea: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    boxShadow: `0 0 0 2.5px ${paint.paper}`,
  },
  shelf: {
    height: SHELF_HEIGHT,
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  // The front edge of a shelf hides the feet of the crayons behind it
  ledge: {
    boxShadow: '0 -3px 0 rgba(23, 23, 28, 0.22)',
  },
  crayon: {
    flex: 1,
    alignItems: 'center',
  },
  front: {
    height: 48,
  },
});
