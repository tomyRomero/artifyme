import { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import { onWeb } from '@/lib/device';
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
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.box,
        // The caret is enough on a phone
        { backgroundColor: colors.field, borderColor: focused && onWeb() ? colors.ink : 'transparent' },
      ]}
    >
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
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, { color: colors.onCard }]}
        {...input}
      />
    </View>
  );
}

const RING = 3;

const styles = StyleSheet.create({
  // The ring is always there, so showing it moves nothing
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: minTouchTarget,
    paddingLeft: 14 - RING,
    borderWidth: RING,
    borderRadius: radii.full,
  },
  icon: {
    width: 24,
    alignItems: 'center',
  },
  // A lineHeight would push single-line text off center on iOS
  input: {
    flex: 1,
    alignSelf: 'stretch',
    fontFamily: typography.row.fontFamily,
    fontWeight: 'fontWeight' in typography.row ? typography.row.fontWeight : undefined,
    fontSize: typography.row.fontSize,
    paddingVertical: 8 - RING,
    paddingRight: 14 - RING,
  },
});
