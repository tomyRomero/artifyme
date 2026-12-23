import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { paint } from '@/theme/colors';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface ListSectionProps {
  title?: string;
  footer?: string;
  children: ReactNode;
}

export function ListSection({ title, footer, children }: ListSectionProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.section}>
      {title && (
        <AppText variant="label" accessibilityRole="header" style={styles.inset}>
          {title}
        </AppText>
      )}
      <View style={[styles.group, { backgroundColor: colors.card }]}>{children}</View>
      {footer && (
        <AppText variant="footnote" color="inkMuted" style={styles.inset}>
          {footer}
        </AppText>
      )}
    </View>
  );
}

interface ListRowProps {
  icon: IconName;
  label: string;
  detail?: string;
  onPress?: () => void;
  destructive?: boolean;
  trailing?: ReactNode;
}

export function ListRow({ icon, label, detail, onPress, destructive = false, trailing }: ListRowProps) {
  const { colors } = useTheme();
  const tint = destructive ? 'danger' : 'onCard';

  const content = (
    <>
      <Icon name={icon} color={colors[tint]} />
      <View style={styles.words}>
        <AppText variant="row" color={tint}>
          {label}
        </AppText>
        {detail && (
          <AppText variant="detail" color="onCardMuted">
            {detail}
          </AppText>
        )}
      </View>
      {trailing ??
        (onPress && (
          <View style={styles.chevron}>
            <Icon name="forward" color={colors[tint]} />
          </View>
        ))}
    </>
  );

  if (!onPress) {
    return (
      <View accessible={!trailing} style={styles.row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

interface SwitchRowProps {
  icon: IconName;
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({ icon, label, value, onValueChange, disabled = false }: SwitchRowProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={value}
      aria-disabled={disabled}
      style={[styles.row, disabled && styles.disabled]}
    >
      <Icon name={icon} color={colors.onCard} />
      <View style={styles.words}>
        <AppText variant="row" color="onCard">
          {label}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: paint.green, false: colors.cardLine }}
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

export function ListDivider() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.cardLine }} />;
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  inset: {
    paddingHorizontal: 18,
  },
  group: {
    borderRadius: radii.card,
    paddingHorizontal: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 50,
    paddingVertical: 6,
  },
  words: {
    flex: 1,
  },
  chevron: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.5,
  },
});
