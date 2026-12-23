import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ColorBox } from '@/components/canvas/ColorBox';
import { useBrush } from '@/lib/brush';
import { onWeb } from '@/lib/device';
import { useHaptics } from '@/lib/haptics';
import { paint } from '@/theme/colors';

export default function PaletteSheet() {
  const brush = useBrush();
  const haptic = useHaptics();
  const close = () => router.back();

  const box = (
    <ColorBox
      color={brush.color}
      recent={brush.recent}
      onPick={(color) => {
        haptic('pick');
        brush.pickColor(color);
        close();
      }}
      onClose={close}
    />
  );

  // A phone puts the box in a sheet of its own (see the root layout). A browser has none.
  if (!onWeb()) {
    return box;
  }
  return (
    <View style={styles.page}>
      <Pressable aria-hidden focusable={false} onPress={close} style={styles.dim} />
      <View role="dialog" aria-label="Colors" style={styles.sheet}>
        {box}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: 8,
  },
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: paint.dim,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: 47,
    overflow: 'hidden',
  },
});
