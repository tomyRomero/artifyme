import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

type BannerTone = 'error' | 'offline' | 'info';

interface BannerProps {
  tone: BannerTone;
  message: string;
  action?: { label: string; onPress: () => void };
  // A close button, for a banner that offers something
  dismiss?: { label: string; onPress: () => void };
}

const icons = { error: 'alert', offline: 'offline', info: 'info' } as const;

export function Banner({ tone, message, action, dismiss }: BannerProps) {
  const { colors } = useTheme();
  const alert = tone !== 'info';

  useEffect(() => {
    if (alert) {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [alert, message]);

  return (
    <View style={[styles.banner, { backgroundColor: colors.card }]}>
      <View style={styles.row} accessible accessibilityRole={alert ? 'alert' : 'text'} accessibilityLabel={message}>
        <Icon name={icons[tone]} size={20} color={tone === 'error' ? colors.danger : colors.onCard} />
        <AppText variant="subhead" color="onCard" style={styles.message}>
          {message}
        </AppText>
      </View>
      {(action || dismiss) && (
        <View style={styles.buttons}>
          {action && <Button label={action.label} onPress={action.onPress} variant="secondary" />}
          {dismiss && (
            <IconButton
              icon="close"
              size={20}
              color="onCard"
              accessibilityLabel={dismiss.label}
              onPress={dismiss.onPress}
            />
          )}
        </View>
      )}
    </View>
  );
}

// The buttons sit at the end of the message's line, and drop below it when there isn't room
const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    columnGap: spacing.sm,
    borderRadius: radii.card,
    paddingHorizontal: 18,
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 200,
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  message: {
    flexShrink: 1,
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
});
