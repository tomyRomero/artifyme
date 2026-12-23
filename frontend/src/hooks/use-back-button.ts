import { useEffect, useEffectEvent } from 'react';
import { BackHandler, Platform } from 'react-native';

// Android's own back button, which leaves a screen without asking
export function useBackButton(onBack: () => void, enabled = true): void {
  const back = useEffectEvent(onBack);

  useEffect(() => {
    if (Platform.OS !== 'android' || !enabled) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => subscription.remove();
  }, [enabled]);
}
