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
import { BlankPair, BusyPair, Pair } from '@/components/artwork/Pair';
import { LoadError } from '@/components/shared/LoadError';
import {
  AppText,
  Banner,
  Chip,
  EmptyState,
  Entrance,
  IconButton,
  PaperStrip,
  Screen,
  SearchField,
  useTabBarSpace,
} from '@/components/ui';
import { useGallery } from '@/hooks/use-artworks';
import { useDebounced } from '@/hooks/use-debounced';
import { useActiveGeneration } from '@/hooks/use-generation-flow';
import { useStyles } from '@/hooks/use-styles';
import { SAVED_MESSAGE } from '@/lib/images';
import { useSession } from '@/lib/session';
import { gutter } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const MAX_WIDTH = 1240;
const COLUMN_GAP = 48;
// Delay so a new card animates in after the studio has closed
const ARRIVAL_DELAY_MS = 350;
// Waits for a pause in typing before searching
const SEARCH_DELAY_MS = 300;
const SEARCH_MAX_LENGTH = 100;

export default function GalleryScreen() {
  const signedIn = useSession().status === 'signedIn';

  if (!signedIn) {
    return (
      <Screen wall="gallery" scroll edges={['top', 'bottom']}>
        <EmptyState
          title="Sign in to keep your art"
          body="Your artworks are saved to your account, ready on any phone you sign in on."
          action={{ label: 'Sign in', onPress: () => router.push('/login') }}
          secondaryAction={{ label: 'Try without an account', onPress: () => router.push('/studio') }}
        />
      </Screen>
    );
  }
  return <Gallery />;
}

function Gallery() {
  const { colors } = useTheme('gallery');
  const { width } = useWindowDimensions();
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

  const columns = width >= 1000 ? 3 : width >= 640 ? 2 : 1;
  const contentWidth = Math.min(width, MAX_WIDTH);
  const pairWidth = (contentWidth - gutter * 2 - COLUMN_GAP * (columns - 1)) / columns;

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
      {searchable && (
        <IconButton
          icon="search"
          variant="glass"
          accessibilityLabel="Search your drawings"
          onPress={() => setSearching(true)}
        />
      )}
    </View>
  );

  const outdated = gallery.isError && gallery.artworks.length > 0;
  const busy = searching ? null : painting;
  // An empty header would still get a gap below it
  const above = (outdated || busy) && (
    <View style={styles.above}>
      {outdated && (
        <Banner
          tone={offline ? 'offline' : 'error'}
          message={
            offline ? "Can't reach ArtifyMe. Showing the drawings already loaded." : "Couldn't refresh your drawings."
          }
          action={{ label: 'Retry', onPress: () => gallery.refetch() }}
        />
      )}
      {busy && <BusyPair generation={busy} width={pairWidth} />}
    </View>
  );

  const empty = loading ? (
    <View accessible accessibilityLabel="Loading your drawings" style={styles.blanks}>
      {Array.from({ length: columns * 2 }, (_, index) => (
        <BlankPair key={index} width={pairWidth} flipped={index % 2 === 1} />
      ))}
    </View>
  ) : gallery.isError ? (
    <LoadError title="Can't load your drawings" error={gallery.error} onRetry={() => gallery.refetch()} />
  ) : filtered ? (
    <EmptyState
      title="No matches"
      body={noMatches(filters.search, styleName)}
      action={{ label: 'Clear filters', onPress: closeSearch }}
    />
  ) : painting ? null : (
    <EmptyState
      title="No drawings yet"
      body="Draw something and we'll turn it into art."
      action={{ label: 'Start drawing', onPress: () => router.push('/studio') }}
    />
  );

  return (
    <Screen
      wall="gallery"
      padded={false}
      header={<View style={[styles.header, { width: contentWidth - gutter * 2 }]}>{header}</View>}
      scrolled={scrolled}
    >
      <FlatList
        // FlatList can't change numColumns on the fly
        key={columns}
        testID="gallery"
        data={gallery.artworks}
        numColumns={columns}
        keyExtractor={(artwork) => artwork.id}
        renderItem={({ item, index }) => {
          const pair = (
            <Pair artwork={item} width={pairWidth} flipped={index % 2 === (busy ? 0 : 1)} onSaved={showSaved} />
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
          { width: contentWidth, paddingTop: searching ? 24 : 16, paddingBottom: bottom },
        ]}
        style={styles.list}
        ListHeaderComponent={above || null}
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
    return `None of your ${styleName} artworks match "${search}".`;
  }
  if (search) {
    return `None of your artworks match "${search}".`;
  }
  return `None of your artworks are in ${styleName} yet.`;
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
  list: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    flexGrow: 1,
    paddingHorizontal: gutter,
    gap: 23,
  },
  above: {
    gap: 23,
  },
  header: {
    alignSelf: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: -4,
  },
  title: {
    flex: 1,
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
