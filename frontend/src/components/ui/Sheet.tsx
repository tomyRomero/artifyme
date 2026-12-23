import { StyleSheet, View, type ViewProps } from 'react-native';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';

interface SheetProps extends ViewProps {
  // In degrees
  tilt?: number;
  // The white edge around a painting
  margin?: number;
}

// A sheet of paper on the wall. It stays white in the dark: a sketch is drawn on it.
export function Sheet({ tilt = 0, margin = 0, style, ...view }: SheetProps) {
  const { colors } = useTheme();

  return (
    <View
      {...view}
      style={[
        styles.sheet,
        { boxShadow: `0 4px 0 ${colors.shadow}`, padding: margin, transform: [{ rotate: `${tilt}deg` }] },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: paint.paper,
  },
});
