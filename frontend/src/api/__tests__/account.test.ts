import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import * as SecureStore from 'expo-secure-store';
import { getProfile, signOut } from '@/api/account';
import { session } from '@/lib/session';
import { fakeResponse, fakeTokens } from '@/test-utils';

const fetchMock = jest.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(async () => {
  await session.forgetSaved();
  await session.signOut();
});

it('keeps the new token when signing out during a refresh', async () => {
  const fresh = { ...fakeTokens(), refreshToken: 'fresh' };
  let answerRefresh = () => {};
  fetchMock.mockImplementation(async (url) => {
    const { pathname } = new URL(url);
    if (pathname === '/api/v1/auth/sessions/refresh') {
      await new Promise<void>((resolve) => (answerRefresh = resolve));
      return fakeResponse(200, fresh);
    }
    return fakeResponse(401);
  });
  await session.save(fakeTokens());
  const profile = getProfile().catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 0));

  const signingOut = signOut({ email: 'ada@example.com' });
  answerRefresh();
  await Promise.all([profile, signingOut]);

  expect(session.get().status).toBe('signedOut');
  expect(await SecureStore.getItemAsync('artifyme.saved.refreshToken')).toBe('fresh');
});
