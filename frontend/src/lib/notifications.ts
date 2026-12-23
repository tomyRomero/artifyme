import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import { router, useNavigationContainerRef, useRootNavigationState, type Href } from 'expo-router';
import type * as ExpoNotifications from 'expo-notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { forgetPushToken, keepPushToken } from '@/api/account';
import { showAlert } from '@/lib/alerts';
import { easProjectId, inExpoGo, onWeb } from '@/lib/device';
import { usePreferences } from '@/lib/preferences';
import { useSession } from '@/lib/session';

export type NotificationSupport =
  { available: true; allowed: boolean; canAsk: boolean } | { available: false; reason: 'expo-go' | 'not-set-up' };

// The channel the API sends to on Android (ExpoPushSender.AndroidChannel)
const ANDROID_CHANNEL = 'artworks';

// Only the app's own screens, whatever a notification's data says
const OPENABLE = /^\/(artwork\/[\w-]+|studio)$/;

const notificationKeys = { support: ['notifications'] as const };

// In Expo Go the library warns as soon as it's imported
function loadNotifications(): typeof ExpoNotifications {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, not at startup
  return require('expo-notifications');
}

export async function notificationSupport(): Promise<NotificationSupport> {
  if (inExpoGo()) {
    return { available: false, reason: 'expo-go' };
  }
  if (onWeb() || !easProjectId()) {
    return { available: false, reason: 'not-set-up' };
  }
  try {
    const { granted, canAskAgain } = await loadNotifications().getPermissionsAsync();
    return { available: true, allowed: granted, canAsk: canAskAgain };
  } catch {
    return { available: false, reason: 'not-set-up' };
  }
}

export function useNotificationSupport() {
  return useQuery({ queryKey: notificationKeys.support, queryFn: notificationSupport });
}

// iOS asks only once. After a refusal, only the Settings app can allow them.
export function useTurnOnNotifications() {
  const queryClient = useQueryClient();
  const preferences = usePreferences();

  return async (): Promise<boolean> => {
    const Notifications = loadNotifications();
    const before = await Notifications.getPermissionsAsync();
    if (!before.granted && !before.canAskAgain) {
      showAlert('Notifications are off for ArtifyMe', 'Allow them in Settings, then turn this on again.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]);
      return false;
    }

    const { granted } = before.granted ? before : await Notifications.requestPermissionsAsync();
    await queryClient.invalidateQueries({ queryKey: notificationKeys.support });
    if (granted) {
      preferences.setArtworkNotifications(true);
    }
    return granted;
  };
}

export function useTurnOffNotifications() {
  const preferences = usePreferences();

  return () => {
    preferences.setArtworkNotifications(false);
    forgetPushToken().catch(() => {});
  };
}

// Sent on every launch, since the phone's token can change
export function usePushRegistration() {
  const current = useSession();
  const { loaded, artworkNotifications } = usePreferences();
  const support = useNotificationSupport().data;
  const sessionId = current.status === 'signedIn' ? current.sessionId : null;
  const wanted = loaded && artworkNotifications && support?.available === true && support.allowed;

  useEffect(() => {
    if (wanted && sessionId) {
      sendPushToken();
    }
  }, [wanted, sessionId]);
}

async function sendPushToken() {
  try {
    const Notifications = loadNotifications();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
        name: 'Finished artworks',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId: easProjectId() });
    await keepPushToken(data);
  } catch (error) {
    if (__DEV__) {
      console.warn('Couldn’t register for notifications', error);
    }
  }
}

// A tap opens the artwork, or the studio after a new drawing failed. An open studio already shows
// what became of its drawing, and the artwork over it would lead to a second one.
export function useNotificationTaps() {
  const navigationReady = useRootNavigationState()?.key !== undefined;
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    if (!navigationReady || onWeb() || inExpoGo() || !easProjectId()) {
      return;
    }
    const Notifications = loadNotifications();
    // The open app already shows the result
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });

    const inOpenStudio = (url: string) => {
      const artworkId = url.split('/')[2];
      const screens = navigation.getRootState()?.routes[0].state?.routes ?? [];
      return screens.some(
        ({ name, params }) => name === 'studio' && (params as { artwork?: string } | undefined)?.artwork === artworkId,
      );
    };
    const open = (response: ExpoNotifications.NotificationResponse | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string' && OPENABLE.test(url) && !inOpenStudio(url)) {
        router.push(url as Href);
      }
    };
    open(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [navigationReady, navigation]);
}
