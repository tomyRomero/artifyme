import { useSyncExternalStore } from 'react';
import type { SessionTokens } from '@/api/types';
import * as SecureStore from '@/lib/secure-store';
import { readText, writeText } from '@/lib/text-files';

// Outside React, where the API client can reach the tokens. On the web they last as long as the tab.
export type Session =
  | { status: 'loading' }
  | { status: 'signedOut'; expired: boolean }
  | { status: 'signedIn'; sessionId: string; userId: string };

export interface Tokens {
  access: string | null;
  refresh: string;
}

const KEYS = {
  sessionId: 'artifyme.sessionId',
  refreshToken: 'artifyme.refreshToken',
  accessToken: 'artifyme.accessToken',
};

// The session kept for Face ID. Enrolling a new face or finger makes the token unreadable for good.
const SAVED = {
  refreshToken: 'artifyme.saved.refreshToken',
  email: 'artifyme.saved.email',
};
const BIOMETRIC: SecureStore.SecureStoreOptions = { requireAuthentication: true };

// Only tells one account from another. The API is what checks a token.
function userOf(accessToken: string | null): string {
  try {
    const payload = accessToken!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return String(JSON.parse(atob(payload)).sub ?? '');
  } catch {
    return '';
  }
}

let current: Session = { status: 'loading' };
let tokens: Tokens | null = null;
const listeners = new Set<() => void>();

function set(next: Session) {
  current = next;
  listeners.forEach((listener) => listener());
}

// One at a time and in order, so a sign-out comes after a save still being written
let lastChange: Promise<unknown> = Promise.resolve();

function inTurn(change: () => Promise<unknown>): Promise<unknown> {
  const turn = lastChange.then(change);
  lastChange = turn.catch(() => {});
  return turn;
}

const INSTALLED = 'installed';

// The keychain outlives the app, so a new install finds the tokens of the one before
async function forgetEarlierInstall() {
  if ((await readText(INSTALLED)) !== null) {
    return;
  }
  const kept = [...Object.values(KEYS), ...Object.values(SAVED)];
  await Promise.all(kept.map((key) => SecureStore.deleteItemAsync(key)));
  writeText(INSTALLED, 'yes');
}

async function store(next: SessionTokens) {
  await SecureStore.setItemAsync(KEYS.sessionId, next.sessionId);
  await SecureStore.setItemAsync(KEYS.refreshToken, next.refreshToken);
  await SecureStore.setItemAsync(KEYS.accessToken, next.accessToken);
}

async function end(expired: boolean) {
  tokens = null;
  set({ status: 'signedOut', expired });
  await inTurn(() => Promise.all(Object.values(KEYS).map((key) => SecureStore.deleteItemAsync(key)))).catch(() => {});
}

export const session = {
  get: (): Session => current,

  tokens: (): Tokens | null => tokens,

  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  async restore() {
    try {
      await forgetEarlierInstall();
      const [sessionId, refresh, access] = await Promise.all([
        SecureStore.getItemAsync(KEYS.sessionId),
        SecureStore.getItemAsync(KEYS.refreshToken),
        SecureStore.getItemAsync(KEYS.accessToken),
      ]);
      if (sessionId && refresh) {
        tokens = { access, refresh };
        set({ status: 'signedIn', sessionId, userId: userOf(access) });
        return;
      }
    } catch {}
    set({ status: 'signedOut', expired: false });
  },

  async save(next: SessionTokens) {
    await inTurn(() => store(next));
    tokens = { access: next.accessToken, refresh: next.refreshToken };
    if (current.status !== 'signedIn' || current.sessionId !== next.sessionId) {
      set({ status: 'signedIn', sessionId: next.sessionId, userId: userOf(next.accessToken) });
    }
  },

  // Null when the session ended before its new tokens were stored
  async renew(staleRefreshToken: string, next: SessionTokens): Promise<Tokens | null> {
    const ended = () => tokens?.refresh !== staleRefreshToken;
    if (ended()) {
      return null;
    }
    // Stored first, and used even when that fails: the API takes the old refresh token a minute longer at most
    await inTurn(() => store(next)).catch(() => {});
    if (ended()) {
      return null;
    }
    tokens = { access: next.accessToken, refresh: next.refreshToken };
    return tokens;
  },

  signOut: () => end(false),

  // A slow request can still carry the token of an older session
  async expire(refreshToken: string) {
    if (tokens?.refresh === refreshToken) {
      await end(true);
    }
  },

  // Signs out but keeps the session behind biometrics. False if it couldn't be kept.
  async signOutAndSave(email: string): Promise<boolean> {
    const refresh = tokens?.refresh;
    if (!refresh) {
      return false;
    }
    try {
      await SecureStore.setItemAsync(SAVED.refreshToken, refresh, BIOMETRIC);
      await SecureStore.setItemAsync(SAVED.email, email);
    } catch {
      await session.forgetSaved();
      return false;
    }
    await end(false);
    return true;
  },

  // Read without asking for Face ID
  async saved(): Promise<{ email: string } | null> {
    try {
      const email = await SecureStore.getItemAsync(SAVED.email);
      return email ? { email } : null;
    } catch {
      return null;
    }
  },

  // Asks for Face ID. 'gone' when biometrics changed since it was saved.
  async openSaved(prompt: string): Promise<{ refreshToken: string } | 'cancelled' | 'gone'> {
    try {
      const refreshToken = await SecureStore.getItemAsync(SAVED.refreshToken, {
        ...BIOMETRIC,
        authenticationPrompt: prompt,
      });
      return refreshToken ? { refreshToken } : 'gone';
    } catch {
      return 'cancelled';
    }
  },

  async forgetSaved() {
    await Promise.all(Object.values(SAVED).map((key) => SecureStore.deleteItemAsync(key))).catch(() => {});
  },
};

export function useSession(): Session {
  return useSyncExternalStore(session.subscribe, session.get, session.get);
}
