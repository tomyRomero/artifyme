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
import { type Wall } from '@/theme/colors';
import { gutter } from '@/theme/tokens';
import { useTheme, WallProvider } from '@/theme/use-theme';

interface ScreenProps {
  children: ReactNode;
  wall?: Wall;
  // Stays in place while the content scrolls under it
  header?: ReactNode;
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
  wall = 'me',
  header,
  scrolled: listScrolled,
  scroll = false,
  edges = ['top'],
  sheet = false,
  padded = true,
}: ScreenProps) {
  const { colors, statusBar } = useTheme(wall);
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const [windowTop, setWindowTop] = useState(0);

  // The insets are the window's. A sheet opens below the status bar on iOS, and fills the screen on Android.
  const belowStatusBar = sheet && Platform.OS === 'ios';
  const paddingTop = !edges.includes('top') ? 0 : belowStatusBar ? 12 : screenTop(insets);
  const content = {
    paddingBottom: edges.includes('bottom') ? screenBottom(insets) : 0,
    paddingHorizontal: padded ? gutter : 0,
  };
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setScrolled(event.nativeEvent.contentOffset.y > 0);

  return (
    <WallProvider wall={wall}>
      <StatusBar style={statusBar} />
      <KeyboardAvoidingView
        testID="screen"
        behavior="padding"
        // It measures itself from its parent, but the keyboard from the top of the screen, which a sheet starts below
        keyboardVerticalOffset={windowTop}
        onLayout={(event) => event.currentTarget?.measureInWindow?.((_x, y) => setWindowTop(y))}
        style={[styles.fill, { backgroundColor: colors.wall, paddingTop }]}
      >
        {header && (
          <View
            testID="screen-header"
            style={[styles.header, { borderBottomColor: (listScrolled ?? scrolled) ? colors.line : 'transparent' }]}
          >
            {header}
          </View>
        )}
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.grow, content]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onScroll={header ? onScroll : undefined}
            scrollEventThrottle={16}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.fill, content]}>{children}</View>
        )}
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
  header: {
    paddingHorizontal: gutter,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
