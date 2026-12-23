import { useEffect } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { selectedState } from '@/components/ui';
import { useReduceMotion } from '@/hooks/use-accessibility';
import { useTablet } from '@/hooks/use-room';
import { useHaptics } from '@/lib/haptics';
import { colorName, isFaintOn, trayColors } from '@/lib/swatches';
import { paint } from '@/theme/colors';
import { minTouchTarget } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { Crayon, CRAYON_WIDTH } from './Crayon';

interface TrayProps {
  color: string;
  onPick: (color: string) => void;
  onOpenColors: () => void;
  // In from the right edge of the screen, next to the paper
  sideways?: boolean;
}

const CRAYON_HEIGHT = 230;
// How far each stands from the edge of the tray that is next to the paper
const RESTING = 64;
const RISEN = 22;
const TABLET_SCALE = 1.4;

export function Tray({ color, onPick, onOpenColors, sideways = false }: TrayProps) {
  const haptic = useHaptics();
  const scale = useTablet() ? TABLET_SCALE : 1;

  return (
    <View style={[styles.tray, sideways && styles.trayDown]}>
      {trayColors(color).map((crayon) => (
        <TrayCrayon
          key={crayon}
          color={crayon}
          selected={crayon === color}
          sideways={sideways}
          scale={scale}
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
  sideways: boolean;
  scale: number;
  onPress: () => void;
  onOpenColors: () => void;
}

function TrayCrayon({ color, selected, sideways, scale, onPress, onOpenColors }: TrayCrayonProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const out = useSharedValue(selected ? RISEN : RESTING);

  useEffect(() => {
    const target = selected ? RISEN : RESTING;
    out.value = reduceMotion ? target : withSpring(target, { damping: 16, stiffness: 260 });
  }, [selected, reduceMotion, out]);

  const place = useAnimatedStyle(() => ({
    transform: [sideways ? { translateX: out.value } : { translateY: out.value }],
  }));
  const [length, thickness] = [CRAYON_HEIGHT * scale, CRAYON_WIDTH * scale];
  // Turned around its middle, with the shaded side down
  const lying: ViewStyle = {
    position: 'absolute',
    left: (length - thickness) / 2,
    top: (thickness - length) / 2,
    transform: [{ rotate: '-90deg' }, { scaleX: -1 }],
  };

  return (
    <Animated.View style={[styles.place, sideways && styles.placeAcross, place]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={colorName(color)}
        {...selectedState(selected)}
        style={sideways ? { width: length, height: Math.max(thickness, minTouchTarget) } : styles.crayon}
      >
        <View style={sideways && lying}>
          <Crayon
            color={color}
            height={CRAYON_HEIGHT}
            scale={scale}
            selected={selected}
            edged={isFaintOn(color, colors.wall)}
          />
        </View>
      </Pressable>
      {selected && (
        <Pressable
          onPress={onOpenColors}
          accessibilityRole="button"
          accessibilityLabel="All colors"
          style={[
            styles.allColors,
            sideways ? styles.allColorsAcross : [styles.allColorsDown, { top: DOTS_AT * scale }],
          ]}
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

// From the tip of the crayon to the button on its wrapper
const DOTS_AT = 86;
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
  trayDown: {
    flexDirection: 'column',
    maxHeight: 640,
    paddingHorizontal: 0,
  },
  placeAcross: {
    justifyContent: 'center',
  },
  allColors: {
    position: 'absolute',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allColorsDown: {
    left: 0,
    right: 0,
  },
  allColorsAcross: {
    left: DOTS_AT * TABLET_SCALE,
    width: 46,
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
