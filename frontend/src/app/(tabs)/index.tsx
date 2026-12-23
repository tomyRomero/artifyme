import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { ApiError } from '@/api/client';
import type { GalleryFilters } from '@/api/types';
import { FirstSheet } from '@/components/artwork/FirstSheet';
import { BlankPair, BusyPair, Pair } from '@/components/artwork/Pair';
import { CrayonBox } from '@/components/canvas/CrayonBox';
import { LoadError } from '@/components/shared/LoadError';
import {
  AppText,
  Banner,
  Button,
  Chip,
  EmptyState,
  Entrance,
  IconButton,
  MarkSheet,
  PaperStrip,
  Screen,
  SearchField,
  useTabBarSpace,
} from '@/components/ui';
import { useGallery } from '@/hooks/use-artworks';
import { useDebounced } from '@/hooks/use-debounced';
import { useActiveGeneration } from '@/hooks/use-generation-flow';
import { useGutter } from '@/hooks/use-room';
import { useStyles } from '@/hooks/use-styles';
import { useUnpainted } from '@/lib/drawing';
import { unpaintedText } from '@/lib/generation-stage';
import { COLUMN_GAP, gridFor, isFlipped } from '@/lib/grid';
import { SAVED_MESSAGE } from '@/lib/images';
import { useSession } from '@/lib/session';
import { gutter, minTouchTarget } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

// Delay so a new card animates in after the studio has closed
const ARRIVAL_DELAY_MS = 350;
// Waits for a pause in typing before searching
const SEARCH_DELAY_MS = 300;
const SEARCH_MAX_LENGTH = 100;
const ROW_GAP = 23;

export default function GalleryScreen() {
  const signedIn = useSession().status === 'signedIn';
  return signedIn ? <Gallery /> : <Guest />;
}

function Guest() {
  const bottom = useTabBarSpace();

  return (
    <Screen title="ArtifyMe" wall="gallery" scroll>
      <View style={[styles.guest, { paddingBottom: bottom }]}>
        <EmptyState
          large
          picture={<CrayonBox open />}
          top={54}
          gap={34}
          title={'Sign in to keep\nyour drawings'}
          body={'They are saved to your account,\nready on any device.'}
          action={{ label: 'Sign in', onPress: () => router.push('/login') }}
          secondaryAction={{ label: 'Try it first', onPress: () => router.push('/studio') }}
        />
      </View>
    </Screen>
  );
}

function Gallery() {
  const { colors } = useTheme('gallery');
  const { width, fontScale } = useWindowDimensions();
  const bottom = useTabBarSpace();
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const [style, setStyle] = useState<string | null>(null);
  const [sort, setSort] = useState<GalleryFilters['sort']>('newest');
  const settledSearch = useDebounced(search.trim(), SEARCH_DELAY_MS);
  const filters = useMemo(() => ({ search: settledSearch, style, sort }), [settledSearch, style, sort]);
  const filtered = filters.search !== '' || filters.style !== null;

  const gallery = useGallery(filters);
  const styleName = useStyles().data?.find((option) => option.id === style)?.name ?? style;
  const inView = useIsFocused();
  const arrivals = useArrivals(
    gallery.artworks,
    gallery.isSuccess && !gallery.isPlaceholderData && inView,
    JSON.stringify(filters),
  );
  const painting = useActiveGeneration();
  const [refreshing, setRefreshing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [saved, setSaved] = useState(false);
  const showSaved = useCallback(() => setSaved(true), []);

  const edge = useGutter();
  const { columns, pairWidth, width: gridWidth } = gridFor(width, edge);

  const loading = gallery.isPending && gallery.fetchStatus === 'fetching';
  const offline = gallery.error instanceof ApiError && gallery.error.status === 0;
  // Nothing to search until there's art
  const searchable = loading || filtered || gallery.artworks.length > 0;

  const closeSearch = () => {
    setSearching(false);
    setSearch('');
    setStyle(null);
    setSort('newest');
  };

  const outdated = gallery.isError && gallery.artworks.length > 0;
  const roomy = width >= 360 && fontScale <= 1.2;
  const tryAgain = outdated && (
    <Button
      variant="paper"
      mark="noConnection"
      label={roomy ? 'Try again' : ''}
      accessibilityLabel={
        offline ? 'Can’t reach ArtifyMe. Try again' : 'Your drawings couldn’t be loaded again. Try again'
      }
      onPress={() => gallery.refetch()}
      style={styles.tryAgain}
    />
  );

  const refresh = async () => {
    setRefreshing(true);
    try {
      await gallery.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const header = searching ? (
    <View>
      <View style={styles.bar}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          accessibilityLabel="Search your drawings"
          placeholder="Search your drawings"
          maxLength={SEARCH_MAX_LENGTH}
          autoFocus
          busy={gallery.isPlaceholderData}
        />
        <IconButton icon="close" variant="glass" accessibilityLabel="Close the search" onPress={closeSearch} />
      </View>
      <Filters
        style={style}
        onStyle={setStyle}
        oldestFirst={sort === 'oldest'}
        onOldestFirst={(oldest) => setSort(oldest ? 'oldest' : 'newest')}
      />
    </View>
  ) : (
    <View style={styles.bar}>
      <AppText variant="display" accessibilityRole="header" style={styles.title}>
        My drawings
      </AppText>
      {tryAgain}
      {searchable && !outdated && (
        <IconButton
          icon="search"
          variant="glass"
          accessibilityLabel="Search your drawings"
          onPress={() => setSearching(true)}
        />
      )}
    </View>
  );

  const busy = searching ? null : painting;
  // It leads the drawings, or stands above what is said when there are none
  const leads = busy !== null && (gallery.isSuccess || outdated);
  const above = (
    <>
      {!searching && <Unpainted />}
      {searching && outdated && <View style={styles.above}>{tryAgain}</View>}
      {busy && !leads && (
        <View style={styles.above}>
          <BusyPair generation={busy} width={pairWidth} />
        </View>
      )}
    </>
  );

  const empty = loading ? (
    <View accessible accessibilityLabel="Loading your drawings" style={styles.blanks}>
      {Array.from({ length: columns * 2 }, (_, index) => (
        <BlankPair key={index} width={pairWidth} flipped={isFlipped(index, columns)} />
      ))}
    </View>
  ) : gallery.isError ? (
    <LoadError title="Can’t load your drawings" error={gallery.error} onRetry={() => gallery.refetch()} top={72} />
  ) : filtered ? (
    <EmptyState
      picture={<MarkSheet mark="question" tilt={-4} width={104} />}
      top={0}
      gap={18}
      actionGap={22}
      title={noMatches(filters.search, styleName)}
      action={{ label: filters.search ? 'Clear search' : 'All styles', onPress: closeSearch }}
    />
  ) : painting ? null : (
    <FirstSheet onStart={() => router.push('/studio')} />
  );

  return (
    <Screen
      title="My drawings"
      wall="gallery"
      wide
      padded={false}
      header={<View style={[styles.header, { width: gridWidth }]}>{header}</View>}
      scrolled={scrolled}
    >
      <FlatList
        // FlatList can't change numColumns on the fly
        key={columns}
        testID="gallery"
        data={leads ? [busy, ...gallery.artworks] : gallery.artworks}
        numColumns={columns}
        keyExtractor={({ id }) => id}
        renderItem={({ item, index }) => {
          if ('status' in item) {
            return <BusyPair generation={item} width={pairWidth} />;
          }
          const pair = (
            <Pair artwork={item} width={pairWidth} flipped={isFlipped(index, columns)} onSaved={showSaved} />
          );
          return arrivals.has(item.id) ? (
            <Entrance testID="arriving" delay={ARRIVAL_DELAY_MS}>
              {pair}
            </Entrance>
          ) : (
            pair
          );
        }}
        columnWrapperStyle={columns > 1 ? styles.row : undefined}
        contentContainerStyle={[
          styles.content,
          { width: gridWidth + edge * 2, paddingHorizontal: edge },
          { paddingTop: searching ? 24 : 16, paddingBottom: bottom },
        ]}
        style={styles.list}
        ListHeaderComponent={above}
        ListHeaderComponentStyle={styles.listHeader}
        ListEmptyComponent={empty}
        ListFooterComponent={
          gallery.isFetchingNextPage ? (
            <ActivityIndicator color={colors.ink} accessibilityLabel="Loading more drawings" />
          ) : null
        }
        onEndReached={() => {
          if (gallery.hasNextPage && !gallery.isFetchingNextPage && !gallery.isError && !gallery.isPlaceholderData) {
            gallery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.6}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 0)}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.ink} />}
      />
      {saved && (
        <View pointerEvents="box-none" style={[styles.strip, { bottom }]}>
          <PaperStrip done message={SAVED_MESSAGE} onHide={() => setSaved(false)} />
        </View>
      )}
    </Screen>
  );
}

// Apart from the gallery, which would render with every stroke that is drawn
function Unpainted() {
  const unpainted = useUnpainted();
  if (!unpainted) {
    return null;
  }
  const { artworkId, title, error, dismiss } = unpainted;

  return (
    <View style={styles.above}>
      <Banner
        tone="error"
        message={unpaintedText(title, error)}
        action={{
          label: 'Open it',
          onPress: () => router.push(artworkId ? { pathname: '/studio', params: { artwork: artworkId } } : '/studio'),
        }}
        dismiss={{ label: 'Close', onPress: dismiss }}
      />
    </View>
  );
}

interface FiltersProps {
  style: string | null;
  onStyle: (id: string | null) => void;
  oldestFirst: boolean;
  onOldestFirst: (oldest: boolean) => void;
}

function Filters({ style, onStyle, oldestFirst, onOldestFirst }: FiltersProps) {
  const options = useStyles().data ?? [];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.chips}
      contentContainerStyle={styles.chipRow}
    >
      {options.length > 0 && <Chip label="All styles" selected={style === null} onPress={() => onStyle(null)} />}
      {options.map((option) => (
        <Chip
          key={option.id}
          label={option.name}
          selected={option.id === style}
          onPress={() => onStyle(option.id === style ? null : option.id)}
        />
      ))}
      <Chip label="Oldest first" selected={oldestFirst} onPress={() => onOldestFirst(!oldestFirst)} />
    </ScrollView>
  );
}

function noMatches(search: string, styleName: string | null): string {
  if (search && styleName) {
    return `No drawing in ${styleName} matches “${search}”`;
  }
  return search ? `No drawing matches “${search}”` : `No drawing in ${styleName} yet`;
}

const NO_ARRIVALS: ReadonlySet<string> = new Set();

// Artworks added at the top since this search first loaded, so they can animate in
function useArrivals(artworks: { id: string }[], loaded: boolean, view: string): ReadonlySet<string> {
  const [seen, setSeen] = useState<{ view: string; known: ReadonlySet<string> | null; arrivals: ReadonlySet<string> }>({
    view,
    known: null,
    arrivals: NO_ARRIVALS,
  });
  const fresh = seen.view !== view;
  const known = fresh ? null : seen.known;
  const arrivals = fresh ? NO_ARRIVALS : seen.arrivals;

  // Computed during render so the card's first frame is already animating
  if (loaded && (known === null || artworks.some((artwork) => !known.has(artwork.id)))) {
    const arrived = new Set(arrivals);
    if (known !== null) {
      for (const artwork of artworks) {
        if (known.has(artwork.id)) {
          break;
        }
        arrived.add(artwork.id);
      }
    }
    setSeen({ view, known: new Set([...(known ?? []), ...artworks.map((artwork) => artwork.id)]), arrivals: arrived });
  }

  return arrivals;
}

const styles = StyleSheet.create({
  guest: {
    flexGrow: 1,
  },
  list: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    flexGrow: 1,
    gap: ROW_GAP,
  },
  // The list leaves a gap below its header even when the header is empty
  listHeader: {
    marginBottom: -ROW_GAP,
  },
  above: {
    marginBottom: ROW_GAP,
  },
  header: {
    alignSelf: 'center',
  },
  bar: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: -4,
  },
  title: {
    flex: 1,
  },
  tryAgain: {
    gap: 7,
    paddingLeft: 12,
    paddingRight: 16,
  },
  // Runs edge to edge, past the header's padding
  chips: {
    marginTop: 12,
    marginHorizontal: -gutter,
  },
  chipRow: {
    gap: 8,
    paddingHorizontal: gutter,
  },
  row: {
    gap: COLUMN_GAP,
  },
  blanks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: COLUMN_GAP,
    rowGap: 26,
  },
  strip: {
    position: 'absolute',
    left: gutter,
    right: gutter,
  },
});
