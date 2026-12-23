import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Between the status bar and the home indicator of the phone the pictures were drawn for
const FULL_HEIGHT = 778;
// The title, a line or two, two buttons and the tab bar, which don't get smaller
const WORDS_HEIGHT = 330;

// How large a picture can be next to its words, from 1 down on a smaller phone
export function useRoom(wordsHeight = WORDS_HEIGHT): number {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const space = height - insets.top - insets.bottom - wordsHeight;
  return Math.max(0.5, Math.min(1, space / (FULL_HEIGHT - wordsHeight), width / 375));
}
