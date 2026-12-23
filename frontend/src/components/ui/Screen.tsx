import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { type Wall } from '@/theme/colors';
import { columnWidth, gutter } from '@/theme/tokens';
import { useTheme, WallProvider } from '@/theme/use-theme';
import { PageTitle } from './PageTitle';
import { UnderWords } from './SideBySide';

interface ScreenProps {
  children: ReactNode;
  // Of the browser tab
  title?: string;
  wall?: Wall;
  // Stays in place while the content scrolls under it
  header?: ReactNode;
  // Stays below the content, and right above the keyboard while there is one
  footer?: ReactNode;
  // At the end of the content instead, and scrolls with it
  footerInContent?: boolean;
  // A menu or a strip, over everything else
  over?: ReactNode;
  // At the end of the content, as wide as the screen
  below?: ReactNode;
  // For content that uses the width of a tablet, such as SideBySide
  wide?: boolean;
  // For a screen that scrolls its own list
  scrolled?: boolean;
  scroll?: boolean;
  // Tab screens leave the bottom to the tab bar
  edges?: ('top' | 'bottom')[];
  // For a route with presentation: 'modal'
  sheet?: boolean;
  padded?: boolean;
}

// The icons in a header have room around them, so it can sit a little under the status bar
export function screenTop(insets: EdgeInsets): number {
  return Math.max(insets.top - 4, 12);
}

export function screenBottom(insets: EdgeInsets): number {
  return insets.bottom + 22;
}

// Android draws edge to edge too
export function Screen({
  children,
  title,
  wall = 'me',
  header,
  footer,
  footerInContent = false,
  over,
  below,
  wide = false,
  scrolled: listScrolled,
  scroll = false,
  edges = ['top'],
  sheet = false,
  padded = true,
}: ScreenProps) {
  const { colors, statusBar } = useTheme(wall);
  const insets = useSafeAreaInsets();
  const typing = useKeyboardOpen();
  const [scrolled, setScrolled] = useState(false);
  const [windowTop, setWindowTop] = useState(0);

  // The insets are the window's. A sheet opens below the status bar on iOS, and fills the screen on Android.
  const belowStatusBar = sheet && Platform.OS === 'ios';
  const paddingTop = !edges.includes('top') ? 0 : belowStatusBar ? 12 : screenTop(insets);
  const paddingBottom = edges.includes('bottom') ? screenBottom(insets) : 0;
  const content = [
    { paddingHorizontal: padded ? gutter : 0 },
    !wide && [styles.column, { maxWidth: columnWidth + (padded ? gutter * 2 : 0) }],
  ];
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setScrolled(event.nativeEvent.contentOffset.y > 0);

  return (
    <WallProvider wall={wall}>
      <StatusBar style={statusBar} />
      {title && <PageTitle title={title} />}
      <KeyboardAvoidingView
        testID="screen"
        behavior="padding"
        // It measures itself from its parent, but the keyboard from the top of the screen, which a sheet starts below
        keyboardVerticalOffset={windowTop}
        onLayout={(event) => event.currentTarget?.measureInWindow?.((_x, y) => setWindowTop(y))}
        style={[styles.fill, { backgroundColor: colors.wall, paddingTop }]}
      >
        {header && (
          <View style={styles.header}>
            {header}
            {(listScrolled ?? scrolled) && (
              <View testID="scrolled-line" style={[styles.line, { backgroundColor: colors.line }]} />
            )}
          </View>
        )}
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.grow, { paddingBottom }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onScroll={header ? onScroll : undefined}
            scrollEventThrottle={16}
          >
            <View style={[!footerInContent && styles.grow, content]}>{children}</View>
            {footerInContent && (
              <View style={[styles.lastInContent, { paddingBottom: screenBottom(insets) }]}>
                <UnderWords>{footer}</UnderWords>
              </View>
            )}
            {below}
          </ScrollView>
        ) : (
          <View style={[styles.fill, content, { paddingBottom }]}>{children}</View>
        )}
        {footer && !footerInContent && (
          <View style={[styles.footer, { paddingBottom: typing ? 12 : screenBottom(insets) }]}>
            {wide ? <UnderWords>{footer}</UnderWords> : <View style={[styles.column, styles.narrow]}>{footer}</View>}
          </View>
        )}
        {over}
      </KeyboardAvoidingView>
    </WallProvider>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  grow: {
    flexGrow: 1,
  },
  column: {
    width: '100%',
    alignSelf: 'center',
  },
  narrow: {
    maxWidth: columnWidth,
  },
  footer: {
    paddingHorizontal: gutter,
    paddingTop: 12,
  },
  lastInContent: {
    paddingHorizontal: gutter,
    paddingTop: 32,
  },
  // Over the content, which can reach up behind it
  header: {
    zIndex: 1,
    paddingHorizontal: gutter,
  },
  // Takes no room, so nothing moves when it shows
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
