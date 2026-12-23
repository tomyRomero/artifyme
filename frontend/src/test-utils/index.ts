import { jest } from '@jest/globals';
import { Dimensions } from 'react-native';
import { act } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { QueryClient } from '@tanstack/react-query';
import type { SessionTokens } from '@/api/types';
import * as device from '@/lib/device';

let issued = 0;

export function fakeTokens(sessionId = 'session-1', userId = '1'): SessionTokens {
  issued += 1;
  return {
    sessionId,
    accessToken: `header.${btoa(JSON.stringify({ sub: userId }))}.${issued}`,
    accessTokenExpiresAt: '2026-09-30T12:15:00Z',
    refreshToken: `refresh-${issued}`,
    refreshTokenExpiresAt: '2026-12-29T12:00:00Z',
  };
}

export function fakeResponse(status: number, body?: unknown, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name] ?? null },
    text: async () => (body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)),
  } as unknown as Response;
}

export async function setWindow(width: number, height: number, fontScale = 1) {
  const size = { width, height, scale: 2, fontScale };
  await act(async () => Dimensions.set({ window: size, screen: size }));
}

function storedFiles(): Map<string, string> {
  return jest.requireMock<{ files: Map<string, string> }>('expo-file-system').files;
}

export function storedValue(name: string): unknown {
  const content = storedFiles().get(`documents/${name}.json`);
  return content === undefined ? undefined : JSON.parse(content);
}

export function store(name: string, value: unknown): void {
  storedFiles().set(`documents/${name}.json`, typeof value === 'string' ? value : JSON.stringify(value));
}

// No retries, and no gc timers, which would keep Jest from exiting
export function testQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
}

export function notificationPermission(
  granted: boolean,
  canAskAgain = true,
): Notifications.NotificationPermissionsStatus {
  const status = granted
    ? Notifications.PermissionStatus.GRANTED
    : canAskAgain
      ? Notifications.PermissionStatus.UNDETERMINED
      : Notifications.PermissionStatus.DENIED;
  return { granted, canAskAgain, status, expires: 'never' };
}

// An installed build, on a phone that allows notifications when asked
export function setUpNotifications({ allowed = false, canAsk = true } = {}) {
  jest.spyOn(device, 'easProjectId').mockReturnValue('test-project');
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(notificationPermission(allowed, canAsk));
  jest.mocked(Notifications.requestPermissionsAsync).mockImplementation(async () => {
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(notificationPermission(true));
    return notificationPermission(true);
  });
}
