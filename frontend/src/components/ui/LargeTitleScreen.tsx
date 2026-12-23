import { useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBeside } from '@/hooks/use-room';
import { nativeDriver } from '@/theme/motion';
import { columnWidth, gutter } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { AppText } from './AppText';
import { PageTitle } from './PageTitle';
import { screenTop } from './Screen';
import { useTabBarSpace } from './TabBar';

const BAR_HEIGHT = 44;
// For two columns under the title
const WIDE_COLUMN = 960;

// The big title scrolls away and a small one fades into the bar above, as in iOS Settings
export function LargeTitleScreen({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = useTabBarSpace();
  const beside = useBeside();
  const [scrollY] = useState(() => new Animated.Value(0));
  const [titleHeight, setTitleHeight] = useState(0);

  const collapsed = scrollY.interpolate({
    inputRange: [titleHeight * 0.5, Math.max(titleHeight, 1)],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.fill, { backgroundColor: colors.wall }]}>
      <PageTitle title={title} />
      <Animated.ScrollView
        testID="large-title-scroll"
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: nativeDriver,
        })}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingTop: screenTop(insets) + 2, paddingBottom: bottom }]}
      >
        <View style={[styles.column, { maxWidth: beside ? WIDE_COLUMN : columnWidth }]}>
          <AppText
            variant="display"
            accessibilityRole="header"
            onLayout={(event) => setTitleHeight(event.nativeEvent.layout.height)}
          >
            {title}
          </AppText>
          {children}
        </View>
      </Animated.ScrollView>
      {/* The big title is the one screen readers hear */}
      <Animated.View
        testID="collapsed-title"
        style={[
          styles.bar,
          { height: insets.top + BAR_HEIGHT, paddingTop: insets.top, backgroundColor: colors.wall, opacity: collapsed },
        ]}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <AppText variant="headline" maxFontSizeMultiplier={1.4}>
          {title}
        </AppText>
        <View style={[styles.line, { backgroundColor: colors.line }]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: gutter,
  },
  column: {
    width: '100%',
    alignSelf: 'center',
  },
});
