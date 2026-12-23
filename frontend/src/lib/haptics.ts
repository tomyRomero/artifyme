import { useCallback } from 'react';
import * as Haptics from 'expo-haptics';
import { usePreferences } from '@/lib/preferences';

const effects = {
  pick: () => Haptics.selectionAsync(),
  undo: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  clear: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  failure: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  delete: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};

export type Haptic = keyof typeof effects;

export function useHaptics(): (haptic: Haptic) => void {
  const { haptics } = usePreferences();

  return useCallback(
    (haptic: Haptic) => {
      if (haptics) {
        effects[haptic]().catch(() => {});
      }
    },
    [haptics],
  );
}
