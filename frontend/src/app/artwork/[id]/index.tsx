import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ArtworkDetails } from '@/api/types';
import { Swap } from '@/components/artwork/Swap';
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
} from '@/components/ui';
import { useArtworkActions } from '@/hooks/use-artwork-actions';
import { useArtwork } from '@/hooks/use-artworks';
import { canShareImages, SAVE_LABEL, SAVED_MESSAGE } from '@/lib/images';

// A longer name takes two lines, in a smaller size
const SHORT_NAME = 20;
const TEXT_WIDTH = 480;
const ARRIVED_MS = 1000;

export default function ArtworkScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: 'painting' }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const query = useArtwork(id);
  const actions = useArtworkActions();
  const [menuOpen, setMenuOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const artwork = query.data;
  const loading = query.isPending && query.fetchStatus === 'fetching';
  const scale = Math.min(1.4, width / 402, Math.max(0.7, height / 874));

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
        <View style={styles.content}>
          <Swap sketchUrl={artwork?.sketchImageUrl ?? null} paintingUrl={artwork?.aiImageUrl ?? null} scale={scale} />
          {artwork && <Words artwork={artwork} onSave={save} />}
        </View>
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

function Words({ artwork, onSave }: { artwork: ArtworkDetails; onSave: () => Promise<void> }) {
  const actions = useArtworkActions();
  const [fetching, setFetching] = useState(false);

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
        numberOfLines={2}
      >
        {artwork.title}
      </AppText>
      {artwork.description && (
        <AppText variant="callout" numberOfLines={2} style={styles.description}>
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
            style={styles.button}
          />
        ) : (
          <Button
            size="lg"
            variant="yellow"
            icon="save"
            label="Save"
            onPress={() => send(onSave)}
            loading={fetching}
            style={styles.button}
          />
        )}
        <Button
          size="lg"
          variant="paper"
          icon="pencil"
          label="Redraw"
          onPress={() => actions.redraw(artwork.id)}
          style={styles.button}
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
  content: {
    alignItems: 'center',
  },
  words: {
    width: '100%',
    maxWidth: TEXT_WIDTH,
    paddingHorizontal: 24,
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
  button: {
    flexGrow: 1,
    flexBasis: 140,
  },
});
