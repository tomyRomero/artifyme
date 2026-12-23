import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { useFonts } from 'expo-font';
import { router, SplashScreen, Stack, useRootNavigationState } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { Cover, OverTheApp } from '@/components/shared/Cover';
import { LockScreen } from '@/components/shared/LockScreen';
import { showAlert } from '@/lib/alerts';
import { useAppLock } from '@/lib/biometrics';
import { BrushProvider } from '@/lib/brush';
import { onWeb } from '@/lib/device';
import { DrawingProvider } from '@/lib/drawing';
import { useNotificationTaps, usePushRegistration } from '@/lib/notifications';
import { PreferencesProvider, usePreferences } from '@/lib/preferences';
import { queryClient } from '@/lib/query-client';
import { session, useSession } from '@/lib/session';
import { palettes, type Wall } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';

export { ErrorBoundary } from 'expo-router';

// Puts the tabs beneath a modal opened by a link
export const unstable_settings = {
  initialRouteName: '(tabs)',
};

// Kept up until the fonts and the session are ready
SplashScreen.preventAutoHideAsync();

// The iPhone draws every weight with its own rounded face
const loadedFonts: Record<string, number> =
  Platform.OS === 'ios'
    ? {}
    : {
        'Nunito-Medium': Nunito_500Medium,
        'Nunito-SemiBold': Nunito_600SemiBold,
        'Nunito-Bold': Nunito_700Bold,
        'Nunito-ExtraBold': Nunito_800ExtraBold,
      };

export default function RootLayout() {
  const [fontsLoaded, error] = useFonts(loadedFonts);
  const sessionRestored = useSession().status !== 'loading';
  const ready = fontsLoaded && sessionRestored;

  useEffect(() => {
    session.restore();
  }, []);

  // Rethrown so the error boundary shows it
  useEffect(() => {
    if (error) {
      throw error;
    }
  }, [error]);

  if (!ready) {
    return null;
  }

  return <RootLayoutNav />;
}

function useSessionEnd() {
  const current = useSession();

  useEffect(() => {
    if (current.status !== 'signedOut') {
      return;
    }
    queryClient.clear();
    if (current.expired) {
      showAlert('Signed out', 'Your session has ended. Sign in again to see and save your artworks.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Sign in', onPress: () => router.push('/login') },
      ]);
    }
  }, [current]);
}

function RootLayoutNav() {
  useSessionEnd();

  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <PreferencesProvider>
          <DrawingProvider>
            <BrushProvider>
              <LockableApp />
            </BrushProvider>
          </DrawingProvider>
        </PreferencesProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function useWelcome() {
  const { loaded, welcomed } = usePreferences();
  const navigationReady = useRootNavigationState()?.key !== undefined;
  const opened = useRef(false);

  useEffect(() => {
    if (loaded && !welcomed && navigationReady && !opened.current) {
      opened.current = true;
      router.push('/welcome');
    }
  }, [loaded, welcomed, navigationReady]);
}

// The stack waits for the first unlock. After that it stays, so a later lock loses nothing.
function LockableApp() {
  const { colors } = useTheme('gallery');
  const { loaded, appLock } = usePreferences();
  const signedIn = useSession().status === 'signedIn';
  const lock = useAppLock({ ready: loaded, signedIn, enabled: appLock });
  const [opened, setOpened] = useState(false);
  if (lock.state === 'open' && !opened) {
    setOpened(true);
  }
  usePushRegistration();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.wall);
  }, [colors.wall]);

  // Without the stored theme, dark mode would flash light
  useEffect(() => {
    if (loaded && lock.state !== 'checking') {
      SplashScreen.hideAsync();
    }
  }, [loaded, lock.state]);

  const hidden = lock.state !== 'open' || lock.covered;
  return (
    <>
      {opened && (
        // TalkBack reads what is under a cover; VoiceOver doesn't
        <View style={styles.root} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
          <AppStack />
        </View>
      )}
      {lock.state === 'locked' ? (
        <OverTheApp>
          <LockScreen onUnlock={lock.unlock} />
        </OverTheApp>
      ) : (
        opened &&
        (lock.covered || lock.state === 'checking') && (
          <OverTheApp>
            <Cover />
          </OverTheApp>
        )
      )}
    </>
  );
}

// The color behind a screen shows while it slides in, past the end of its scrolling and below a sheet
function useBackdrops() {
  const { scheme } = useTheme();
  const backdrop = (color: string) => ({ contentStyle: { backgroundColor: color } });
  return {
    wall: (wall: Wall) => backdrop(palettes[wall][scheme].wall),
    colorBox: backdrop(palettes.draw[scheme].boxFront),
  };
}

function AppStack() {
  const { wall, colorBox } = useBackdrops();
  const { status } = useSession();
  useWelcome();
  useNotificationTaps();

  return (
    <Stack screenOptions={{ headerShown: false, ...wall('me') }}>
      <Stack.Screen name="(tabs)" options={wall('gallery')} />
      <Stack.Screen name="about" />
      <Stack.Screen
        name="studio"
        options={{
          // Under a full screen modal, iOS adds the opened artwork only after the painting has slid away
          presentation: Platform.OS === 'ios' ? 'transparentModal' : 'fullScreenModal',
          // A stray swipe would lose the sketch
          gestureEnabled: false,
          ...wall('draw'),
        }}
      />
      <Stack.Screen
        name="welcome"
        options={{ presentation: 'fullScreenModal', gestureEnabled: false, ...wall('draw') }}
      />
      <Stack.Screen
        name="palette"
        options={
          onWeb()
            ? { presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }
            : { presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetCornerRadius: 47, ...colorBox }
        }
      />
      <Stack.Screen name="contact" />
      <Stack.Screen name="login" options={{ presentation: 'modal' }} />
      <Stack.Screen name="signup" options={{ presentation: 'modal' }} />
      {/* Stays to say that the account is gone */}
      <Stack.Screen name="delete-account" />
      {/* Not while the session is still being read, which would lose the page a browser reloads */}
      <Stack.Protected guard={status !== 'signedOut'}>
        <Stack.Screen
          name="artwork/[id]/index"
          // Already in place when the painting it comes from slides away
          options={({ route }) => ({
            ...wall('artwork'),
            animation: (route.params as { from?: string } | undefined)?.from === 'painting' ? 'none' : 'default',
          })}
        />
        <Stack.Screen name="artwork/[id]/made" options={wall('artwork')} />
        <Stack.Screen name="devices" />
        <Stack.Screen name="password" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
