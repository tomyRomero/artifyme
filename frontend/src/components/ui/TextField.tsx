import { useState, type Ref } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { paint } from '@/theme/colors';
import { radii } from '@/theme/tokens';
import { typography } from '@/theme/type';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  // For a field whose question is asked by the screen's title
  hideLabel?: boolean;
  helper?: string;
  error?: string;
  ref?: Ref<TextInput>;
  style?: StyleProp<ViewStyle>;
  boxStyle?: StyleProp<ViewStyle>;
}

export function TextField({
  label,
  hideLabel = false,
  helper,
  error,
  secureTextEntry,
  ref,
  onFocus,
  onBlur,
  style,
  boxStyle,
  ...input
}: TextFieldProps) {
  const { scheme, colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  return (
    <View style={[styles.field, style]}>
      {/* Screen readers get the label from the input */}
      {!hideLabel && (
        <AppText variant="label" aria-hidden accessibilityElementsHidden importantForAccessibility="no">
          {label}
        </AppText>
      )}
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.field,
            borderColor: error ? colors.danger : focused ? colors.ink : 'transparent',
          },
          boxStyle,
        ]}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.onCardMuted}
          selectionColor={colors.onCard}
          keyboardAppearance={scheme}
          secureTextEntry={secureTextEntry && !revealed}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, input.multiline && styles.area, { color: colors.onCard }]}
          {...input}
        />
        {secureTextEntry && (
          <IconButton
            icon={revealed ? 'eyeOff' : 'eye'}
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            color="onCardMuted"
            onPress={() => setRevealed((shown) => !shown)}
            style={styles.reveal}
          />
        )}
      </View>
      {error ? (
        <View style={styles.message} accessible accessibilityRole="alert" accessibilityLabel={error}>
          <View style={styles.badge}>
            <AppText variant="detailStrong" maxFontSizeMultiplier={1} style={styles.mark}>
              !
            </AppText>
          </View>
          <AppText variant="label" style={styles.messageText}>
            {error}
          </AppText>
        </View>
      ) : helper ? (
        <AppText variant="footnote" color="inkMuted">
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}

const RING = 3;

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  // The ring is always there, so showing it moves nothing
  box: {
    flexDirection: 'row',
    minHeight: 52,
    borderWidth: RING,
    borderRadius: radii.card,
  },
  // No lineHeight: on iOS it pushes single-line text off center
  input: {
    flex: 1,
    fontFamily: typography.body.fontFamily,
    fontWeight: 'fontWeight' in typography.body ? typography.body.fontWeight : undefined,
    fontSize: typography.body.fontSize,
    paddingHorizontal: 20 - RING,
    paddingVertical: 12 - RING,
  },
  area: {
    lineHeight: typography.body.lineHeight,
    paddingHorizontal: 18 - RING,
    paddingVertical: 14 - RING,
    textAlignVertical: 'top',
  },
  reveal: {
    alignSelf: 'center',
    marginRight: 2,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 2,
  },
  badge: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: paint.red,
  },
  mark: {
    color: paint.paper,
  },
  messageText: {
    flexShrink: 1,
  },
});
