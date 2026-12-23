import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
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
  action?: Action;
  secondaryAction?: Action;
}

export function EmptyState({ title, body, picture, top, gap = 40, action, secondaryAction }: EmptyStateProps) {
  const room = useRoom();

  return (
    <View style={[styles.container, top === undefined ? styles.centered : { paddingTop: top * room }]}>
      {picture}
      <View style={[styles.words, picture !== undefined && { marginTop: gap * room }]}>
        <AppText variant="title1" accessibilityRole="header" style={styles.text}>
          {title}
        </AppText>
        {body && (
          <AppText color="inkMuted" style={styles.text}>
            {body}
          </AppText>
        )}
      </View>
      {action && <Button label={action.label} onPress={action.onPress} size="lg" style={styles.action} />}
      {secondaryAction && <Button label={secondaryAction.label} onPress={secondaryAction.onPress} variant="link" />}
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
  },
  action: {
    minWidth: 210,
    marginTop: 30,
    marginBottom: 8,
  },
});
