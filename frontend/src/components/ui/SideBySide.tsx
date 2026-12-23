import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useBeside } from '@/hooks/use-room';
import { columnWidth, gutter } from '@/theme/tokens';

interface SideBySideProps {
  // Words that stand above the picture on a phone
  before?: ReactNode;
  picture: ReactNode;
  // In a screen that isn't padded itself
  padded?: boolean;
  // Both start at the top, instead of standing in the middle
  fromTop?: boolean;
  // On a phone, both stand in the middle, for when no button follows at the bottom
  middle?: boolean;
  children: ReactNode;
}

// The picture between the words on a phone, and on the left of them on a wide screen. Turning a
// tablet changes only styles, so typed words and running animations stay.
export function SideBySide({
  before,
  picture,
  padded = false,
  fromTop = false,
  middle = false,
  children,
}: SideBySideProps) {
  const beside = useBeside();
  const words = [styles.words, padded && !beside && styles.padded];

  return (
    <View
      testID="side-by-side"
      style={[styles.above, middle && styles.inMiddle, beside && styles.beside, beside && fromTop && styles.top]}
    >
      {before && <View style={words}>{before}</View>}
      <View style={beside ? [styles.half, fromTop && styles.top] : styles.full}>{picture}</View>
      <View style={[words, beside ? before !== undefined && styles.next : !middle && styles.rest]}>{children}</View>
    </View>
  );
}

// For buttons at the bottom of the screen, below the words
export function UnderWords({ children }: { children: ReactNode }) {
  const beside = useBeside();

  return (
    <View style={beside ? styles.beside : styles.full}>
      <View style={[styles.words, !beside && styles.middle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  above: {
    flexGrow: 1,
    alignItems: 'center',
  },
  inMiddle: {
    justifyContent: 'center',
  },
  beside: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingLeft: '50%',
    paddingRight: 40,
  },
  top: {
    justifyContent: 'flex-start',
  },
  words: {
    width: '100%',
    maxWidth: columnWidth,
  },
  padded: {
    maxWidth: columnWidth + gutter * 2,
    paddingHorizontal: gutter,
  },
  next: {
    marginTop: 12,
  },
  middle: {
    alignSelf: 'center',
  },
  // Down to the bottom, for a button that stands there
  rest: {
    flexGrow: 1,
  },
  full: {
    alignSelf: 'stretch',
  },
  half: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '50%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
