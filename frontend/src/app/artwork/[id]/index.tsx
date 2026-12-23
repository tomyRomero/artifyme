import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ArtworkDetails } from '@/api/types';
import { STAGE, Swap } from '@/components/artwork/Swap';
import { LoadError } from '@/components/shared/LoadError';
import {
  AppText,
  Button,
  EmptyState,
  IconButton,
  MarkSheet,
  Menu,
  MenuDivider,
  MenuItem,
  PaperStrip,
  Screen,
  ScreenHeader,
  screenTop,
  SideBySide,
} from '@/components/ui';
import { useArtworkActions } from '@/hooks/use-artwork-actions';
import { useArtwork } from '@/hooks/use-artworks';
import { useBeside, useLargeText, useTablet } from '@/hooks/use-room';
import { canShareImages, SAVE_LABEL, SAVED_MESSAGE } from '@/lib/images';

// A longer name takes two lines, in a smaller size
const SHORT_NAME = 20;
// What is not the picture: above and below it, and with the words under it
const EDGES = 90;
const WORDS = 344;
const SMALLEST = 0.7;
const ARRIVED_MS = 1000;

export default function ArtworkScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: 'painting' }>();
  const insets = useSafeAreaInsets();
  const query = useArtwork(id);
  const actions = useArtworkActions();
  const [menuOpen, setMenuOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const artwork = query.data;
  const loading = query.isPending && query.fetchStatus === 'fetching';
  const scale = useSwapScale();

  // Only its arrival goes without a slide, not its way back
  useEffect(() => {
    if (from) {
      const timer = setTimeout(() => router.setParams({ from: undefined }), ARRIVED_MS);
      return () => clearTimeout(timer);
    }
  }, [from]);

  const save = async () => {
    setMenuOpen(false);
    if (await actions.save(id)) {
      setSaved(true);
    }
  };

  return (
    <Screen
      title={artwork?.title}
      wall="artwork"
      scroll
      edges={['top', 'bottom']}
      padded={false}
      wide
      header={
        <ScreenHeader>
          {artwork && (
            <IconButton
              icon="more"
              accessibilityLabel="More"
              expanded={menuOpen}
              onPress={() => setMenuOpen(true)}
              style={styles.more}
            />
          )}
        </ScreenHeader>
      }
      over={
        <>
          {saved && (
            <View pointerEvents="box-none" style={[styles.strip, { top: screenTop(insets) - 5 }]}>
              <PaperStrip done message={SAVED_MESSAGE} onHide={() => setSaved(false)} />
            </View>
          )}
          {menuOpen && artwork && (
            <Menu onClose={() => setMenuOpen(false)} style={[styles.menu, { top: screenTop(insets) }]}>
              <MenuItem icon="save" label={SAVE_LABEL} onPress={save} />
              {artwork.howItWasMade && (
                <MenuItem
                  icon="info"
                  label="How it was made"
                  onPress={() => {
                    setMenuOpen(false);
                    router.push({ pathname: '/artwork/[id]/made', params: { id } });
                  }}
                />
              )}
              <MenuDivider />
              <MenuItem
                icon="bin"
                label="Delete"
                destructive
                onPress={() => {
                  setMenuOpen(false);
                  actions.confirmDelete(artwork, () => router.back());
                }}
              />
            </Menu>
          )}
        </>
      }
    >
      {artwork || loading ? (
        <SideBySide
          padded
          picture={
            <View style={styles.pictures}>
              <Swap
                sketchUrl={artwork?.sketchImageUrl ?? null}
                paintingUrl={artwork?.aiImageUrl ?? null}
                scale={scale}
              />
            </View>
          }
        >
          {artwork && <Words artwork={artwork} onSave={save} />}
        </SideBySide>
      ) : query.isError ? (
        <LoadError title="Can’t load this drawing" error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <EmptyState
          picture={<MarkSheet mark="question" tilt={-4} />}
          title="This drawing isn’t here"
          body="It was deleted, or never existed."
          action={{ label: 'Back to My drawings', onPress: () => router.dismissTo('/') }}
        />
      )}
    </Screen>
  );
}

// As large as the screen has room for, and never taller than it
function useSwapScale(): number {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const beside = useBeside();
  const tablet = useTablet();

  if (beside) {
    const free = height - insets.top - insets.bottom - EDGES;
    return Math.max(SMALLEST, Math.min(width / 2 / STAGE.width, free / STAGE.height));
  }
  if (tablet) {
    return Math.max(SMALLEST, Math.min(width / STAGE.width, (height - WORDS) / STAGE.height));
  }
  return Math.min(width / STAGE.width, Math.max(SMALLEST, height / 874));
}

function Words({ artwork, onSave }: { artwork: ArtworkDetails; onSave: () => Promise<void> }) {
  const actions = useArtworkActions();
  const [fetching, setFetching] = useState(false);
  const lines = useLargeText() ? undefined : 2;
  // Side by side, until the letters are too large for it
  const button = { flexGrow: 1, flexBasis: 140 * useWindowDimensions().fontScale };

  // The painting is downloaded first, which can take a while
  const send = (action: () => Promise<void>) => {
    setFetching(true);
    action().finally(() => setFetching(false));
  };

  return (
    <View style={styles.words}>
      <AppText
        variant={artwork.title.length > SHORT_NAME ? 'title1' : 'display'}
        accessibilityRole="header"
        numberOfLines={lines}
      >
        {artwork.title}
      </AppText>
      {artwork.description && (
        <AppText variant="callout" numberOfLines={lines} style={styles.description}>
          {artwork.description}
        </AppText>
      )}
      <View style={styles.buttons}>
        {canShareImages ? (
          <Button
            size="lg"
            variant="yellow"
            icon="share"
            label="Share"
            onPress={() => send(() => actions.share(artwork.id))}
            loading={fetching}
            style={button}
          />
        ) : (
          <Button
            size="lg"
            variant="yellow"
            icon="save"
            label="Save"
            onPress={() => send(onSave)}
            loading={fetching}
            style={button}
          />
        )}
        <Button
          size="lg"
          variant="paper"
          icon="pencil"
          label="Redraw"
          onPress={() => actions.redraw(artwork.id)}
          style={button}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  more: {
    marginRight: -10,
  },
  menu: {
    right: 16,
  },
  strip: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  pictures: {
    alignSelf: 'center',
  },
  words: {
    paddingHorizontal: 4,
  },
  description: {
    marginTop: 4,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 20,
  },
});
