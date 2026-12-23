import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Scribble } from '@/components/artwork/Scribble';
import { Sketch } from '@/components/canvas/Sketch';
import { AppText, Button, PageTitle, screenBottom, screenTop, Sheet, SideBySide, UnderWords } from '@/components/ui';
import { DrawingSunflowers } from '@/components/welcome/DrawingSunflowers';
import { useReduceMotion } from '@/hooks/use-accessibility';
import { useBeside, useLargeText, useTablet } from '@/hooks/use-room';
import { onWeb } from '@/lib/device';
import { usePreferences } from '@/lib/preferences';
import { SUNFLOWERS, SUNFLOWERS_WORDS } from '@/lib/samples';
import { paint, palettes, type Wall } from '@/theme/colors';
import { durations } from '@/theme/motion';
import { gutter, radii } from '@/theme/tokens';
import { typography } from '@/theme/type';
import { useTheme, WallProvider } from '@/theme/use-theme';

const SHEET_RATIO = 1.5;
const SHEET_WIDTH = 270;
// Of the width of a tablet
const TABLET_SHARE = 0.66;
const BESIDE_SHARE = 0.36;
// With its tilt and its shadow
const TILTED_RATIO = 1.56;
// What the words, the dots and the button take on a small phone
const ROOM_FOR_WORDS = 373;
// The header, and the dots and the button below the words
const ROOM_BESIDE = 214;
const PAINTING_MS = 6000;
const TYPING_PAUSE_MS = 600;
const LETTER_MS = 90;
const BUBBLE_WIDTH = 346;
const BUBBLE_HEIGHT = 62;

interface PageProps {
  // Of the sheet of paper
  width: number;
  showing: boolean;
}

const PAGES: { wall: Wall; title: string; body: string; picture: (page: PageProps) => ReactNode }[] = [
  {
    wall: 'draw',
    title: 'Draw anything',
    body: onWeb() ? 'A few simple lines are enough.' : 'A few simple lines with your finger are enough.',
    picture: ({ width, showing }) => (
      <Sheet tilt={-3}>
        <DrawingSunflowers width={width} active={showing} />
      </Sheet>
    ),
  },
  {
    wall: 'describe',
    title: 'Say what it is',
    body: 'A few words tell the painter what your lines are meant to be.',
    picture: (page) => <SayingWhatItIs {...page} />,
  },
  {
    wall: 'painting',
    title: 'Watch it get colored in',
    body: 'The painting follows your lines and is saved with your drawings.',
    picture: ({ width, showing }) => (
      <Sheet
        tilt={-1.5}
        accessible
        accessibilityRole="image"
        accessibilityLabel="A crayon coloring the sunflowers in, until they are a painting"
      >
        <Scribble
          sketch={<Sketch strokes={SUNFLOWERS} width={width} height={width * SHEET_RATIO} />}
          painting={require('@/assets/samples/sunflowers.jpg')}
          progress={showing ? 1 : 0}
          // Starts over each time the page shows
          paceMs={showing ? PAINTING_MS : 0}
          width={width}
          color="#F6AE2D"
          crayon
        />
      </Sheet>
    ),
  },
];

export default function WelcomeScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const preferences = usePreferences();
  const pager = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const scrolled = useSharedValue(0);
  const { wall } = PAGES[page];
  const { scheme, statusBar } = useTheme(wall);
  const last = page === PAGES.length - 1;

  const walls = PAGES.map((item) => palettes[item.wall][scheme].wall);
  const background = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(scrolled.value, [0, 1, 2], walls),
  }));

  const beside = useBeside();
  const words = ROOM_FOR_WORDS + (useLargeText() ? 140 : 0);
  const space = height - insets.top - insets.bottom - (beside ? ROOM_BESIDE : words);
  const tablet = useTablet();
  const largest = tablet ? width * (beside ? BESIDE_SHARE : TABLET_SHARE) : SHEET_WIDTH;
  const sheet = Math.min(largest, Math.max(120, space / (tablet ? TILTED_RATIO : SHEET_RATIO)));

  const finish = (startDrawing: boolean) => {
    preferences.finishWelcome();
    if (startDrawing) {
      router.replace('/studio');
    } else {
      router.back();
    }
  };

  const next = () => {
    if (last) {
      finish(true);
    } else {
      pager.current?.scrollTo({ x: (page + 1) * width, animated: !reduceMotion });
    }
  };

  return (
    <WallProvider wall={wall}>
      <PageTitle title="Welcome" />
      <StatusBar style={statusBar} />
      <Animated.View style={[styles.fill, background]}>
        <View style={[styles.header, { paddingTop: screenTop(insets) }]}>
          <Button variant="text" label="Skip" onPress={() => finish(false)} />
        </View>

        <ScrollView
          ref={pager}
          testID="welcome-pages"
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => {
            const at = nativeEvent.contentOffset.x / width;
            scrolled.set(at);
            setPage(Math.min(PAGES.length - 1, Math.max(0, Math.round(at))));
          }}
        >
          {PAGES.map((item, index) => (
            <WallProvider key={item.title} wall={item.wall}>
              {/* Scrolls at the largest text sizes */}
              <ScrollView
                style={{ width }}
                contentContainerStyle={styles.page}
                showsVerticalScrollIndicator={false}
                contentInsetAdjustmentBehavior="never"
              >
                <SideBySide
                  padded
                  picture={
                    <View style={[styles.picture, { height: sheet * SHEET_RATIO }]}>
                      {item.picture({ width: sheet, showing: index === page })}
                    </View>
                  }
                >
                  <View style={[styles.words, beside && styles.wordsBeside]}>
                    <AppText
                      variant="display"
                      accessibilityRole="header"
                      accessibilityLabel={`${item.title}. Page ${index + 1} of ${PAGES.length}`}
                    >
                      {item.title}
                    </AppText>
                    <AppText color="inkMuted">{item.body}</AppText>
                  </View>
                </SideBySide>
              </ScrollView>
            </WallProvider>
          ))}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: screenBottom(insets) }]}>
          <UnderWords>
            <View style={styles.next}>
              <Dots page={page} />
              <Button size="lg" label={last ? 'Start drawing' : 'Next'} onPress={next} />
            </View>
          </UnderWords>
        </View>
      </Animated.View>
    </WallProvider>
  );
}

function Dots({ page }: { page: number }) {
  const current = useSharedValue(page);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    current.value = reduceMotion ? page : withTiming(page, { duration: durations.base });
  }, [page, reduceMotion, current]);

  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {PAGES.map((item, index) => (
        <Dot key={item.title} index={index} current={current} />
      ))}
    </View>
  );
}

function Dot({ index, current }: { index: number; current: SharedValue<number> }) {
  const { colors } = useTheme();
  const long = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(current.value - index));
    return { width: 10 + 18 * near, opacity: 0.28 + 0.72 * near };
  });

  return <Animated.View style={[styles.dot, { backgroundColor: colors.ink }, long]} />;
}

function SayingWhatItIs({ width, showing }: PageProps) {
  const words = useTyped(SUNFLOWERS_WORDS, showing);
  const window = useWindowDimensions();
  const paper = width * (240 / SHEET_WIDTH);
  const room = (useBeside() ? window.width / 2 : window.width) - 56;
  const bubble = Math.min(room / BUBBLE_WIDTH, Math.max(1, width / SHEET_WIDTH), 1.5);
  const { fontSize, lineHeight } = typography.title2;

  return (
    <View
      style={styles.saying}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`The sketch, and the words typed for it: ${SUNFLOWERS_WORDS}`}
    >
      <View
        style={[
          styles.bubble,
          { width: BUBBLE_WIDTH * bubble, minHeight: BUBBLE_HEIGHT * bubble, paddingHorizontal: 26 * bubble },
        ]}
      >
        {/* Part of the picture, so it keeps the size that fits the bubble */}
        <AppText
          variant="title2"
          allowFontScaling={false}
          numberOfLines={1}
          style={[styles.typed, { fontSize: fontSize * bubble, lineHeight: lineHeight * bubble }]}
        >
          {words}
        </AppText>
        <View style={[styles.caret, { height: 21 * bubble }]} />
        <View style={styles.tail} />
      </View>
      <Sheet tilt={2} style={{ marginTop: BUBBLE_HEIGHT * bubble - 8 - width * (26 / SHEET_WIDTH) }}>
        <Sketch strokes={SUNFLOWERS} width={paper} height={paper * SHEET_RATIO} />
      </Sheet>
    </View>
  );
}

function useTyped(text: string, typing: boolean): string {
  const reduceMotion = useReduceMotion();
  const [letters, setLetters] = useState(0);

  useEffect(() => {
    setLetters(0);
    if (!typing || reduceMotion) {
      return;
    }
    let typed = 0;
    let timer = setTimeout(function typeLetter() {
      typed += 1;
      setLetters(typed);
      if (typed < text.length) {
        timer = setTimeout(typeLetter, LETTER_MS);
      }
    }, TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, typing, reduceMotion]);

  return reduceMotion ? text : text.slice(0, letters);
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  // Lines the word up with the page's edge, not with the edge of its touch area
  header: {
    zIndex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: gutter - 8,
  },
  picture: {
    alignSelf: 'center',
  },
  page: {
    flexGrow: 1,
    paddingTop: 20,
    paddingBottom: 12,
  },
  words: {
    marginTop: 51,
    gap: 8,
  },
  wordsBeside: {
    marginTop: 0,
  },
  next: {
    gap: 26,
  },
  footer: {
    paddingTop: 8,
    paddingHorizontal: gutter,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    height: 10,
    borderRadius: 5,
  },
  saying: {
    alignItems: 'center',
  },
  bubble: {
    position: 'absolute',
    zIndex: 1,
    top: -8,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.full,
    backgroundColor: paint.onPaper,
  },
  typed: {
    color: paint.paper,
  },
  caret: {
    width: 2.5,
    marginLeft: 2,
    backgroundColor: paint.paper,
  },
  tail: {
    position: 'absolute',
    left: 78,
    top: '100%',
    marginTop: -1,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderTopWidth: 17,
    borderColor: 'transparent',
    borderTopColor: paint.onPaper,
  },
});
