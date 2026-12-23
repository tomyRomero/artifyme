import { memo, useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Link, router } from 'expo-router';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { ArtworkSummary, Generation } from '@/api/types';
import { Sketch } from '@/components/canvas/Sketch';
import SignedImage from '@/components/shared/SignedImage';
import { AppText, Menu, MenuItem, Sheet } from '@/components/ui';
import { useReduceMotion, useScreenReader } from '@/hooks/use-accessibility';
import { useArtworkActions } from '@/hooks/use-artwork-actions';
import { useArtwork } from '@/hooks/use-artworks';
import { ACTIVE_POLL_INTERVAL_MS } from '@/hooks/use-generation-flow';
import { useLargeText } from '@/hooks/use-room';
import { onWeb } from '@/lib/device';
import { useDrawing } from '@/lib/drawing';
import { canShareImages, SAVE_LABEL } from '@/lib/images';
import { stageOf, stageProgress, stageText } from '@/lib/generation-stage';
import { timeAgoInSentence } from '@/lib/time';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';
import { Scribble } from './Scribble';

interface PairProps {
  artwork: ArtworkSummary;
  width: number;
  // The painting on the left, for every second pair
  flipped: boolean;
  onSaved: () => void;
}

const MARGIN = 7;
// How far a tilted sheet reaches past its place
const CORNERS = 11;

// A sketch and its painting, side by side on the wall
export const Pair = memo(function Pair({ artwork, width, flipped, onSaved }: PairProps) {
  const actions = useArtworkActions();
  const screenReader = useScreenReader();

  const run: Record<string, () => void> = {
    share: () => actions.share(artwork.id),
    save: async () => {
      if (await actions.save(artwork.id)) {
        onSaved();
      }
    },
    redraw: () => actions.redraw(artwork.id),
    delete: () => actions.confirmDelete(artwork),
  };

  // The phone's long press, for a mouse
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const rightClick = {
    onContextMenu: (event: { preventDefault: () => void; clientX: number; clientY: number }) => {
      event.preventDefault();
      setMenuAt({ x: event.clientX, y: event.clientY });
    },
  };

  const href = { pathname: '/artwork/[id]', params: { id: artwork.id } } as const;
  const card = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={describe(artwork)}
      accessibilityActions={[
        { name: 'share', label: 'Share' },
        { name: 'save', label: SAVE_LABEL },
        { name: 'redraw', label: 'Redraw' },
        { name: 'delete', label: 'Delete' },
      ]}
      onAccessibilityAction={(event) => run[event.nativeEvent.actionName]?.()}
      style={styles.card}
    >
      {({ pressed }) => (
        <PairLayout
          width={width}
          flipped={flipped}
          pressed={pressed}
          title={artwork.title}
          sketch={artwork.sketchImageUrl ? <SignedImage url={artwork.sketchImageUrl} style={styles.image} /> : null}
          painting={<SignedImage url={artwork.imageUrl} style={styles.image} />}
          margin={MARGIN}
        />
      )}
    </Pressable>
  );

  if (onWeb()) {
    return (
      <View style={{ width }} {...rightClick}>
        <Link href={href} asChild>
          {card}
        </Link>
        {menuAt && <PairMenu at={menuAt} run={run} onClose={() => setMenuAt(null)} />}
      </View>
    );
  }
  // The native menu's wrapper hides the pair from screen readers, which reach the same
  // actions through the pair's own accessibility actions instead
  if (screenReader) {
    return (
      <View style={{ width }}>
        <Link href={href} asChild>
          {card}
        </Link>
      </View>
    );
  }
  return (
    // On iOS the link puts its menu beside the pair, and the row would add its gap for both
    <View style={{ width }}>
      <Link href={href} asChild>
        <Link.Trigger>{card}</Link.Trigger>
        <Link.Menu>
          <Link.MenuAction icon="square.and.arrow.up" onPress={run.share}>
            Share
          </Link.MenuAction>
          <Link.MenuAction icon="square.and.arrow.down" onPress={run.save}>
            {SAVE_LABEL}
          </Link.MenuAction>
          <Link.MenuAction icon="pencil" onPress={run.redraw}>
            Redraw
          </Link.MenuAction>
          <Link.MenuAction icon="trash" destructive onPress={run.delete}>
            Delete
          </Link.MenuAction>
        </Link.Menu>
      </Link>
    </View>
  );
});

const MENU = { width: 248, height: 212 };

function PairMenu({
  at,
  run,
  onClose,
}: {
  at: { x: number; y: number };
  run: Record<string, () => void>;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <Modal transparent onRequestClose={onClose}>
      <Menu
        onClose={onClose}
        style={{
          left: Math.max(12, Math.min(at.x, width - MENU.width - 12)),
          top: Math.max(12, Math.min(at.y, height - MENU.height - 12)),
        }}
      >
        {canShareImages && <MenuItem icon="share" label="Share" onPress={pick(run.share)} />}
        <MenuItem icon="save" label={SAVE_LABEL} onPress={pick(run.save)} />
        <MenuItem icon="pencil" label="Redraw" onPress={pick(run.redraw)} />
        <MenuItem icon="bin" label="Delete" destructive onPress={pick(run.delete)} />
      </Menu>
    </Modal>
  );
}

// The one being painted now. It opens the painter.
export function BusyPair({ generation, width }: { generation: Generation; width: number }) {
  const { artworkId } = generation;
  const { sent, paths } = useDrawing(artworkId ?? undefined);
  const strokes = sent ?? (paths.length > 0 ? paths : null);
  const redrawn = useArtwork(artworkId).data?.sketchImageUrl;
  const sheetWidth = width / 2;
  const paintingWidth = sheetWidth - MARGIN * 2;
  const sketchOf = (size: number) =>
    strokes ? (
      <Sketch strokes={strokes} width={size} height={size * 1.5} />
    ) : redrawn ? (
      <SignedImage url={redrawn} style={styles.image} />
    ) : (
      <View style={styles.image} />
    );
  const stage = stageOf(generation, null);
  const title = stageText(stage);

  return (
    <Pressable
      onPress={() => router.push(artworkId ? { pathname: '/studio', params: { artwork: artworkId } } : '/studio')}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="Opens its progress"
      style={{ width }}
    >
      {({ pressed }) => (
        <PairLayout
          width={width}
          pressed={pressed}
          title={title}
          sketch={sketchOf(sheetWidth)}
          margin={MARGIN}
          painting={
            <Scribble
              sketch={sketchOf(paintingWidth)}
              painting={generation.preview}
              progress={stageProgress(stage)}
              paceMs={ACTIVE_POLL_INTERVAL_MS}
              width={paintingWidth}
              color={paint.crayon}
            />
          }
        />
      )}
    </Pressable>
  );
}

// Where the pairs will hang, while the first page loads
export function BlankPair({ width, flipped }: { width: number; flipped: boolean }) {
  const { scheme } = useTheme();
  const reduceMotion = useReduceMotion();
  const [low, high] = scheme === 'dark' ? [0.18, 0.36] : [0.42, 0.72];
  const opacity = useSharedValue((low + high) / 2);

  useEffect(() => {
    if (!reduceMotion) {
      opacity.value = low;
      opacity.value = withRepeat(withTiming(high, { duration: 1100, easing: Easing.inOut(Easing.ease) }), -1, true);
    }
    return () => cancelAnimation(opacity);
  }, [reduceMotion, low, high, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View testID="blank-pair" style={[{ width }, pulse]}>
      <PairLayout width={width} flipped={flipped} sketch={null} painting={null} />
      <View style={[styles.blankTitle, { width: flipped ? 210 : 112, backgroundColor: paint.paper }]} />
    </Animated.View>
  );
}

interface PairLayoutProps {
  width: number;
  flipped?: boolean;
  pressed?: boolean;
  sketch: ReactNode;
  painting: ReactNode;
  // The white edge around the painting
  margin?: number;
  title?: string;
}

function PairLayout({ width, flipped = false, pressed = false, sketch, painting, margin, title }: PairLayoutProps) {
  const largeText = useLargeText();
  const sheet = { width: width / 2, height: (width / 2) * 1.5 };

  const sketchSheet = (
    <Sheet tilt={flipped ? 3 : -3} style={[sheet, styles.lower]}>
      {sketch}
    </Sheet>
  );

  return (
    <View style={pressed && styles.pressed}>
      <View style={styles.sheets}>
        {!flipped && sketchSheet}
        <Sheet tilt={flipped ? -1.5 : 1.5} margin={margin} style={sheet}>
          {painting}
        </Sheet>
        {flipped && sketchSheet}
      </View>
      {title !== undefined && (
        <AppText variant="headline" numberOfLines={largeText ? undefined : 1} style={styles.title}>
          {title}
        </AppText>
      )}
    </View>
  );
}

// e.g. "Couch. A comfy couch. Made 3 days ago."
function describe(artwork: ArtworkSummary): string {
  return [artwork.title, artwork.description, `Made ${timeAgoInSentence(artwork.creationDateTime)}`]
    .filter((part): part is string => Boolean(part))
    .map((part) => part.trim().replace(/[.!?]+$/, ''))
    .join('. ')
    .concat('.');
}

const styles = StyleSheet.create({
  // iOS lifts this view's own box on a long press, so it reaches around the tilted corners
  card: {
    margin: -CORNERS,
    padding: CORNERS,
  },
  pressed: {
    opacity: 0.8,
  },
  sheets: {
    flexDirection: 'row',
  },
  lower: {
    top: 6,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  title: {
    marginTop: 15,
  },
  blankTitle: {
    height: 14,
    marginTop: 19,
    borderRadius: 7,
  },
});
