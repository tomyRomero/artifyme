import { Pressable, StyleSheet } from 'react-native';
import { minTouchTarget, radii } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { selectedState } from './selected';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function Chip({ label, selected, onPress }: ChipProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...selectedState(selected)}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? colors.button : colors.buttonQuiet },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="chip" color={selected ? 'onButton' : 'ink'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: radii.full,
  },
  pressed: {
    opacity: 0.7,
  },
});
