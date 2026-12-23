import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { gutter } from '@/theme/tokens';

// Between the status bar and the home indicator of the phone the pictures were drawn for
const FULL_HEIGHT = 778;
const PHONE_WIDTH = 402;
// The title, a line or two, two buttons and the tab bar, which don't get smaller
const WORDS_HEIGHT = 350;

// Wider than any phone held upright
const TABLET_WIDTH = 600;
const LARGEST = 1.5;
const TABLET_GUTTER = 40;

// Between a screen's edge and its content
export function useGutter(): number {
  return useTablet() ? TABLET_GUTTER : gutter;
}

export function useTablet(): boolean {
  return useWindowDimensions().width >= TABLET_WIDTH;
}

// Words that are cut short at the usual size take the lines they need at a larger one
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale > 1.3;
}

// On a wide screen a picture is next to its words, and the paper next to its tools
export function useBeside(): boolean {
  const { width, height } = useWindowDimensions();
  return width > height && width >= 800 && height >= 480;
}

// A tablet held upright has room to spare below its content
export function useUprightTablet(): boolean {
  const beside = useBeside();
  return useTablet() && !beside;
}

// How large a picture can be above its words: from 1 down on a smaller phone, and up on a tablet
export function useRoom(wordsHeight = WORDS_HEIGHT): number {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const space = height - insets.top - insets.bottom - wordsHeight;
  const largest = useTablet() ? LARGEST : 1;
  return Math.max(0.4, Math.min(largest, space / (FULL_HEIGHT - wordsHeight), width / 375));
}

// For a picture in SideBySide, which has half of a wide screen
export function useRoomBeside(): number {
  const { width } = useWindowDimensions();
  const above = useRoom();
  return useBeside() ? Math.min(LARGEST, width / 2 / PHONE_WIDTH) : above;
}
