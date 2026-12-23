import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Between the status bar and the home indicator of the phone the pictures were drawn for
const FULL_HEIGHT = 778;

// How large a picture can be next to its words, from 1 down on a smaller phone
export function useRoom(): number {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return Math.max(0.5, Math.min(1, (height - insets.top - insets.bottom) / FULL_HEIGHT, width / 375));
}
