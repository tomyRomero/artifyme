import { type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useRoom } from '@/hooks/use-room';
import { AppText } from './AppText';
import { Button } from './Button';

interface Action {
  label: string;
  onPress: () => void;
}

interface EmptyStateProps {
  title: string;
  body?: string;
  picture?: ReactNode;
  // From the top of the space to the picture
  top?: number;
  // Between the picture and the words
  gap?: number;
  // Between the words and the buttons
  actionGap?: number;
  // The largest words, and buttons as wide as the screen
  large?: boolean;
  action?: Action;
  secondaryAction?: Action;
}

export function EmptyState({
  title,
  body,
  picture,
  top,
  gap = 40,
  actionGap = 40,
  large = false,
  action,
  secondaryAction,
}: EmptyStateProps) {
  const room = useRoom();
  const button = large ? styles.wide : styles.narrow;

  return (
    <View style={[styles.container, top === undefined ? styles.centered : { paddingTop: top * room }]}>
      {picture}
      <View style={[styles.words, picture !== undefined && { marginTop: gap * room }]}>
        <AppText variant={large ? 'display' : 'title1'} accessibilityRole="header" style={styles.text}>
          {title}
        </AppText>
        {body && (
          <AppText color="inkMuted" style={styles.text}>
            {body}
          </AppText>
        )}
      </View>
      {action && (
        <View style={[styles.actions, { marginTop: actionGap * room }]}>
          <Button label={action.label} onPress={action.onPress} size="lg" style={button} />
          {secondaryAction && (
            <Button
              label={secondaryAction.label}
              onPress={secondaryAction.onPress}
              variant="secondary"
              size="lg"
              style={button}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    paddingBottom: 24,
  },
  centered: {
    justifyContent: 'center',
  },
  words: {
    alignSelf: 'stretch',
    gap: 8,
    paddingHorizontal: 4,
  },
  text: {
    textAlign: 'center',
    // Lines of about the same length, where the browser can do it
    ...Platform.select({ web: { textWrap: 'balance' } as object }),
  },
  actions: {
    alignSelf: 'stretch',
    gap: 12,
  },
  wide: {
    alignSelf: 'stretch',
  },
  narrow: {
    alignSelf: 'center',
    minWidth: 210,
  },
});
