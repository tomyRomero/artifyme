import { useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { Entrance } from './Entrance';
import { Icon } from './Icon';

interface PaperStripProps {
  message: string;
  // Something was done, so it gets a tick
  done?: boolean;
  action?: { label: string; onPress: () => void };
  onHide: () => void;
}

export const STRIP_DURATION_MS = 4000;

// A strip of paper that says what happened, then goes
export function PaperStrip({ message, done = false, action, onHide }: PaperStripProps) {
  const { colors } = useTheme();

  // Latest onHide without restarting the timer
  const hide = useEffectEvent(onHide);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => hide(), STRIP_DURATION_MS);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <Entrance rise={-8} style={styles.place}>
      <View
        testID="paper-strip"
        accessibilityLiveRegion="polite"
        style={[styles.strip, { boxShadow: `0 4px 0 ${colors.shadow}` }]}
      >
        {done && <Icon name="check" color={paint.green} />}
        <AppText variant="strong" style={styles.message}>
          {message}
        </AppText>
        {action && <Button label={action.label} onPress={action.onPress} variant="paper" style={styles.action} />}
      </View>
    </Entrance>
  );
}

const styles = StyleSheet.create({
  place: {
    alignItems: 'center',
  },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 18,
    backgroundColor: paint.paper,
    transform: [{ rotate: '-1.5deg' }],
  },
  message: {
    flexShrink: 1,
    paddingVertical: 8,
    color: paint.onPaper,
  },
  action: {
    marginRight: -10,
  },
});
