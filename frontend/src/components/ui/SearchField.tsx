import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { minTouchTarget, radii } from '@/theme/tokens';
import { typography } from '@/theme/type';
import { useTheme } from '@/theme/use-theme';
import { Icon } from './Icon';

interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  accessibilityLabel: string;
  placeholder: string;
  maxLength?: number;
  autoFocus?: boolean;
  busy?: boolean;
}

export function SearchField({ accessibilityLabel, busy = false, ...input }: SearchFieldProps) {
  const { scheme, colors } = useTheme();

  return (
    <View style={[styles.box, { backgroundColor: colors.field }]}>
      <View style={styles.icon}>
        {busy ? (
          <ActivityIndicator size="small" color={colors.onCard} accessibilityLabel="Searching" />
        ) : (
          <Icon name="search" color={colors.onCard} />
        )}
      </View>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        placeholderTextColor={colors.onCardMuted}
        selectionColor={colors.onCard}
        keyboardAppearance={scheme}
        returnKeyType="search"
        autoCorrect={false}
        style={[styles.input, { color: colors.onCard }]}
        {...input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: minTouchTarget,
    paddingLeft: 14,
    borderRadius: radii.full,
  },
  icon: {
    width: 24,
    alignItems: 'center',
  },
  // No lineHeight: on iOS it pushes single-line text off center
  input: {
    flex: 1,
    alignSelf: 'stretch',
    fontFamily: typography.row.fontFamily,
    fontWeight: 'fontWeight' in typography.row ? typography.row.fontWeight : undefined,
    fontSize: typography.row.fontSize,
    paddingVertical: 8,
    paddingRight: 14,
  },
});
