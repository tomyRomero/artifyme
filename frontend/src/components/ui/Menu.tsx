import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { onWeb } from '@/lib/device';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { selectedState } from './selected';

interface MenuProps {
  onClose: () => void;
  // Where the panel sits on the screen
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}

// Drawn last on a screen, over everything on it
export function Menu({ onClose, style, children }: MenuProps) {
  const { colors } = useTheme();

  useEffect(() => {
    if (onWeb()) {
      const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  return (
    <Animated.View
      entering={FadeIn.duration(120)}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      style={styles.layer}
    >
      <Pressable accessibilityRole="button" accessibilityLabel="Close the menu" onPress={onClose} style={styles.dim} />
      <View style={[styles.panel, { backgroundColor: colors.menu, boxShadow: `0 4px 0 ${colors.shadow}` }, style]}>
        {children}
      </View>
    </Animated.View>
  );
}

interface MenuItemProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  selected?: boolean;
}

export function MenuItem({ icon, label, onPress, destructive = false, selected }: MenuItemProps) {
  const { colors } = useTheme();
  const tint = destructive ? 'danger' : 'onMenu';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...selectedState(selected)}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <Icon name={icon} color={colors[tint]} />
      <AppText variant="row" color={tint} style={styles.label}>
        {label}
      </AppText>
      {selected && <Icon name="check" size={20} color={colors[tint]} />}
    </Pressable>
  );
}

export function MenuDivider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
  },
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: paint.dim,
  },
  panel: {
    position: 'absolute',
    width: 248,
    borderRadius: 30,
    paddingVertical: 10,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 48,
    paddingHorizontal: 22,
    paddingVertical: 8,
  },
  label: {
    flex: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  divider: {
    height: 1,
    marginHorizontal: 22,
    marginVertical: 8,
    backgroundColor: 'rgba(128, 128, 128, 0.28)',
  },
});
