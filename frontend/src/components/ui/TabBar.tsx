import type { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, type Tabs } from 'expo-router';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { useGutter, useTablet } from '@/hooks/use-room';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { paint, type Wall } from '@/theme/colors';
import { useTheme, WallProvider } from '@/theme/use-theme';
import { AppText } from './AppText';
import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { label: string; icon: IconName; wall: Wall }> = {
  index: { label: 'Drawings', icon: 'drawings', wall: 'gallery' },
  profile: { label: 'Me', icon: 'me', wall: 'me' },
};

const HEIGHT = 62;

function bottomGap(insets: EdgeInsets): number {
  return Math.max(insets.bottom - 8, 16);
}

// What a tab leaves free below its content, since the bar lies over it
export function useTabBarSpace(): number {
  return bottomGap(useSafeAreaInsets()) + HEIGHT + 24;
}

export function TabBar({ state, navigation }: TabBarProps) {
  const { wall } = TABS[state.routes[state.index].name];
  const { colors } = useTheme(wall);
  const insets = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  const tablet = useTablet();
  const edge = useGutter();

  // Android lifts the bar onto the keyboard, where it would cover the results of a search
  if (typing && Platform.OS === 'android') {
    return null;
  }
  return (
    <View
      style={[styles.place, { bottom: bottomGap(insets) }, tablet && { paddingHorizontal: edge }]}
      pointerEvents="box-none"
    >
      <WallProvider wall={wall}>
        <Glass style={styles.bar}>
          <View role="tablist" style={styles.tabs}>
            {state.routes.map((route, index) => {
              const tab = TABS[route.name];
              const selected = index === state.index;
              return (
                <Pressable
                  key={route.key}
                  role="tab"
                  aria-selected={selected}
                  accessibilityLabel={tab.label}
                  onPress={() => {
                    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!selected && !event.defaultPrevented) {
                      navigation.navigate(route.name);
                    }
                  }}
                  style={[styles.tab, selected && { backgroundColor: colors.glassSelected }]}
                >
                  <Icon name={tab.icon} color={colors.ink} />
                  {/* Capped, because the bar's height is fixed */}
                  <AppText variant="tab" maxFontSizeMultiplier={1.4}>
                    {tab.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Glass>
      </WallProvider>
      <Pressable
        onPress={() => router.push('/studio')}
        accessibilityRole="button"
        accessibilityLabel="Draw"
        style={({ pressed }) => [styles.draw, pressed && styles.pushed]}
      >
        <Icon name="pencil" size={28} color={paint.paper} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 21,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bar: {
    height: HEIGHT,
    padding: 4,
    borderRadius: HEIGHT / 2,
  },
  tabs: {
    flex: 1,
    flexDirection: 'row',
  },
  tab: {
    width: 92,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    borderRadius: 27,
  },
  draw: {
    width: HEIGHT,
    height: HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: HEIGHT / 2,
    backgroundColor: paint.crayonRed,
    boxShadow: `0 5px 0 ${paint.crayonRedLip}`,
  },
  pushed: {
    top: 3,
    boxShadow: `0 2px 0 ${paint.crayonRedLip}`,
  },
});
