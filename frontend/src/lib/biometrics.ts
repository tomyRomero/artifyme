import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import * as LocalAuthentication from 'expo-local-authentication';
import { inExpoGo } from '@/lib/device';

export interface BiometricSupport {
  available: boolean;
  // "Face ID", "Touch ID" or a generic name, for labels
  name: string;
}

export async function biometricSupport(): Promise<BiometricSupport> {
  // Expo Go says Face ID is set up, but iOS then asks for the passcode
  if (Platform.OS === 'ios' && inExpoGo()) {
    return { available: false, name: biometricName([]) };
  }
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    return { available: hardware && enrolled, name: biometricName(types) };
  } catch {
    // Nothing is offered that may not work
    return { available: false, name: biometricName([]) };
  }
}

export function useBiometrics() {
  return useQuery({ queryKey: ['biometrics'], queryFn: biometricSupport });
}

export function biometricName(types: LocalAuthentication.AuthenticationType[]): string {
  const { FACIAL_RECOGNITION, FINGERPRINT } = LocalAuthentication.AuthenticationType;
  if (Platform.OS === 'ios') {
    return types.includes(FINGERPRINT) && !types.includes(FACIAL_RECOGNITION) ? 'Touch ID' : 'Face ID';
  }
  return types.includes(FINGERPRINT) ? 'fingerprint' : 'biometrics';
}

// The phone's passcode is offered when the biometric read fails
export async function promptBiometrics(promptMessage = 'Unlock ArtifyMe'): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Cancel' });
    return result.success;
  } catch {
    return false;
  }
}

// Face ID can be off for the app alone, and the passcode still opens it
async function canUnlock(): Promise<boolean> {
  const { NONE } = LocalAuthentication.SecurityLevel;
  return LocalAuthentication.getEnrolledLevelAsync().then(
    (level) => level !== NONE,
    () => true,
  );
}

export type LockState = 'checking' | 'locked' | 'open';

// Away for this long, and the app locks again
export const RELOCK_AFTER_MS = 5 * 60_000;

// A restored session with the lock on waits for an unlock, and so does one come back to after a while
export function useAppLock({ ready, signedIn, enabled }: { ready: boolean; signedIn: boolean; enabled: boolean }) {
  const [state, setState] = useState<LockState>('checking');
  const [covered, setCovered] = useState(false);
  const leftAt = useRef<number | null>(null);
  const guarded = signedIn && enabled;

  // Nothing to lock when signed out or with the lock off. Signing out from the lock screen
  // opens the app, signed out.
  if ((state === 'checking' && ready && !guarded) || (state === 'locked' && !signedIn)) {
    setState('open');
  }

  const checking = state === 'checking' && ready && guarded;
  useEffect(() => {
    if (!checking) {
      return;
    }
    let cancelled = false;
    canUnlock().then((lockable) => {
      if (!cancelled) {
        setState(lockable ? 'locked' : 'open');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [checking]);

  // The app switcher takes its picture of the app as it leaves
  useEffect(() => {
    if (!guarded) {
      return;
    }
    const subscription = AppState.addEventListener('change', (next) => {
      setCovered(next !== 'active');
      if (next === 'background') {
        leftAt.current ??= Date.now();
      } else if (next === 'active' && leftAt.current !== null) {
        if (Date.now() - leftAt.current >= RELOCK_AFTER_MS) {
          Keyboard.dismiss();
          setState((current) => (current === 'open' ? 'checking' : current));
        }
        leftAt.current = null;
      }
    });
    return () => {
      subscription.remove();
      setCovered(false);
    };
  }, [guarded]);

  const unlock = useCallback(async () => {
    if (await promptBiometrics()) {
      setState('open');
    }
  }, []);

  return { state, covered, unlock };
}
