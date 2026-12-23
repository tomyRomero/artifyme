import { Pressable, StyleSheet, View } from 'react-native';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { selectedState } from './selected';

interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();

  return (
    <View role="group" aria-label={accessibilityLabel} style={[styles.control, { backgroundColor: colors.cardLine }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            {...selectedState(selected)}
            style={[styles.option, selected && styles.selected]}
          >
            <AppText
              variant="label"
              color="onCard"
              maxFontSizeMultiplier={1.4}
              style={selected && { color: paint.onPaper }}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  control: {
    flex: 1,
    flexDirection: 'row',
    padding: 3,
    borderRadius: 25,
  },
  option: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    paddingHorizontal: 8,
  },
  selected: {
    backgroundColor: paint.paper,
  },
});
