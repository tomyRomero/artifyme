import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { selectedState } from '@/components/ui';
import { useReduceMotion } from '@/hooks/use-accessibility';
import { useHaptics } from '@/lib/haptics';
import { colorName, isFaintOn, trayColors } from '@/lib/swatches';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';
import { Crayon } from './Crayon';

interface TrayProps {
  color: string;
  onPick: (color: string) => void;
  onOpenColors: () => void;
}

const CRAYON_HEIGHT = 230;
// How far down each stands from the top of the tray
const RESTING = 64;
const RISEN = 22;

export function Tray({ color, onPick, onOpenColors }: TrayProps) {
  const haptic = useHaptics();

  return (
    <View style={styles.tray}>
      {trayColors(color).map((crayon) => (
        <TrayCrayon
          key={crayon}
          color={crayon}
          selected={crayon === color}
          onPress={() => {
            if (crayon !== color) {
              haptic('pick');
              onPick(crayon);
            }
          }}
          onOpenColors={onOpenColors}
        />
      ))}
    </View>
  );
}

interface TrayCrayonProps {
  color: string;
  selected: boolean;
  onPress: () => void;
  onOpenColors: () => void;
}

function TrayCrayon({ color, selected, onPress, onOpenColors }: TrayCrayonProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const top = useSharedValue(selected ? RISEN : RESTING);

  useEffect(() => {
    const target = selected ? RISEN : RESTING;
    top.value = reduceMotion ? target : withSpring(target, { damping: 16, stiffness: 260 });
  }, [selected, reduceMotion, top]);

  const height = useAnimatedStyle(() => ({ transform: [{ translateY: top.value }] }));

  return (
    <Animated.View style={[styles.place, height]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={colorName(color)}
        {...selectedState(selected)}
        style={styles.crayon}
      >
        <Crayon color={color} height={CRAYON_HEIGHT} selected={selected} edged={isFaintOn(color, colors.wall)} />
      </Pressable>
      {selected && (
        <Pressable
          onPress={onOpenColors}
          accessibilityRole="button"
          accessibilityLabel="All colors"
          style={styles.allColors}
        >
          <View style={styles.dots}>
            {DOTS.map((dot) => (
              <View key={dot} style={[styles.dot, { backgroundColor: dot }]} />
            ))}
          </View>
        </Pressable>
      )}
    </Animated.View>
  );
}

const DOTS = [paint.crayonRed, paint.yellow, paint.green, '#6874E7'];

const styles = StyleSheet.create({
  tray: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 9,
  },
  place: {
    flex: 1,
  },
  crayon: {
    alignItems: 'center',
  },
  allColors: {
    position: 'absolute',
    top: 86,
    left: 0,
    right: 0,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    width: 34,
    height: 34,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 6,
    borderRadius: 17,
    backgroundColor: paint.paper,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
});
