import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import * as SecureStore from '@/lib/secure-store';

const INSTALL_ID_KEY = 'artifyme.installId';

let installId: string | null = null;

export async function getInstallId(): Promise<string> {
  if (installId) {
    return installId;
  }
  // In a browser each tab has its own, like the session: a sign-in ends the session its install id had before
  installId = await SecureStore.getItemAsync(INSTALL_ID_KEY);
  if (!installId) {
    installId = Crypto.randomUUID();
    await SecureStore.setItemAsync(INSTALL_ID_KEY, installId);
  }
  return installId;
}

// No Face ID, haptics or notifications, and no other device to hand a drawing to
export function onWeb(): boolean {
  return Platform.OS === 'web';
}

// An iPad has none
export function hasHaptics(): boolean {
  return !onWeb() && !(Platform.OS === 'ios' && Platform.isPad);
}

export const platform: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';

export const WEB_BROWSER = 'Web browser';

// "iPhone 17 Pro" or "Pixel 9"
export function deviceModel(): string | undefined {
  if (onWeb()) {
    return WEB_BROWSER;
  }
  return Device.modelName?.slice(0, 100) ?? undefined;
}

// Expo Go can't use some native features, such as Face ID on iOS
export function inExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

// Set by `eas init`. Push notifications need it.
export function easProjectId(): string | undefined {
  return Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
}

export function appVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}
