import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import * as SecureStore from '@/lib/secure-store';
import { readText, writeText } from '@/lib/text-files';

const INSTALL_ID_KEY = 'artifyme.installId';

let installId: string | null = null;

export async function getInstallId(): Promise<string> {
  if (installId) {
    return installId;
  }
  // On the web, secure storage is the tab's own, and a browser is one device whatever its tabs
  const [read, write] = onWeb() ? [readText, writeText] : [SecureStore.getItemAsync, SecureStore.setItemAsync];
  installId = await read(INSTALL_ID_KEY);
  if (!installId) {
    installId = Crypto.randomUUID();
    await write(INSTALL_ID_KEY, installId);
  }
  return installId;
}

// No Face ID, haptics or notifications, and no other device to hand a drawing to
export function onWeb(): boolean {
  return Platform.OS === 'web';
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
