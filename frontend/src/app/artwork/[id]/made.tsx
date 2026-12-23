import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ArtworkDetails, HowItWasMade } from '@/api/types';
import { PainterNote } from '@/components/artwork/PainterNote';
import { LoadError } from '@/components/shared/LoadError';
import SignedImage from '@/components/shared/SignedImage';
import { AppText, EmptyState, MarkSheet, Screen, ScreenHeader, Sheet, SideBySide } from '@/components/ui';
import { useArtwork } from '@/hooks/use-artworks';
import { useBeside } from '@/hooks/use-room';
import { useStyles } from '@/hooks/use-styles';
import { duration } from '@/lib/time';
import { columnWidth } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const DEVICES: Record<string, string> = { mps: 'Apple GPU', cuda: 'NVIDIA GPU', cpu: 'CPU' };

export default function MadeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useArtwork(id);
  const artwork = query.data;
  // Reloaded in a browser, there is no artwork beneath to go back to
  const leave = () => router.dismissTo({ pathname: '/artwork/[id]', params: { id } });

  return (
    <Screen
      title="How it was made"
      wall="artwork"
      scroll
      wide
      edges={['top', 'bottom']}
      header={<ScreenHeader onLeave={leave} />}
    >
      <SideBySide
        before={
          <AppText variant="display" accessibilityRole="header" style={styles.title}>
            How it was made
          </AppText>
        }
        picture={artwork?.howItWasMade && <Pictures artwork={artwork} making={artwork.howItWasMade} />}
      >
        {artwork?.howItWasMade ? (
          <Making artwork={artwork} making={artwork.howItWasMade} />
        ) : query.isError ? (
          <LoadError title="Can’t load this drawing" error={query.error} onRetry={() => query.refetch()} />
        ) : query.isPending && query.fetchStatus === 'fetching' ? null : (
          <EmptyState
            picture={<MarkSheet mark="question" tilt={-4} />}
            title="Nobody wrote it down"
            body="This one was made before ArtifyMe kept notes."
            action={{ label: 'Back', onPress: leave }}
          />
        )}
      </SideBySide>
    </Screen>
  );
}

interface MakingProps {
  artwork: ArtworkDetails;
  making: HowItWasMade;
}

function Pictures({ artwork, making }: MakingProps) {
  const beside = useBeside();

  return (
    <View style={[styles.pictures, beside && styles.picturesBeside]}>
      <Picture caption="Your sketch" url={artwork.sketchImageUrl} tilt={-2} />
      <Picture caption="The outline" url={making.outlineImageUrl} tilt={1} />
      <Picture caption="The painting" url={artwork.aiImageUrl} tilt={-1} margin={5} />
    </View>
  );
}

function Making({ artwork, making }: MakingProps) {
  const { colors } = useTheme();
  const style = useStyles().data?.find((option) => option.id === artwork.style)?.name ?? artwork.style;
  const seconds = making.startedAt ? (Date.parse(making.finishedAt) - Date.parse(making.startedAt)) / 1000 : null;
  const description = artwork.description?.trim() ?? '';
  const labelWidth = 92 * Math.min(1.6, useWindowDimensions().fontScale);
  // The words can have been changed since
  const added = making.prompt.startsWith(description) ? making.prompt.slice(description.length) : null;

  const facts: [string, string | null][] = [
    ['Style', style],
    ['Model', making.model],
    ['Steps', String(making.steps)],
    ['Seed', String(making.seed)],
    ['Painted in', seconds === null ? null : duration(seconds)],
    ['Ran on', making.device ? (DEVICES[making.device] ?? making.device) : null],
  ];
  const known = facts.filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <View>
      <View style={styles.section}>
        <PainterNote verb="read" description={added === null ? making.prompt : description} added={added || null} />
      </View>
      <View style={styles.section}>
        {known.map(([label, value], index) => (
          <View
            key={label}
            accessible
            accessibilityLabel={`${label}: ${value}`}
            style={[styles.fact, index > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}
          >
            <AppText color="inkMuted" style={{ width: labelWidth }}>
              {label}
            </AppText>
            <AppText variant="strong" style={styles.value}>
              {value}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

interface PictureProps {
  caption: string;
  url: string | null;
  tilt: number;
  margin?: number;
}

function Picture({ caption, url, tilt, margin }: PictureProps) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={caption} style={styles.picture}>
      <Sheet tilt={tilt} margin={margin} style={styles.sheet}>
        <SignedImage url={url} style={styles.image} />
      </Sheet>
      {/* Capped so a word fits under its picture */}
      <AppText variant="label" maxFontSizeMultiplier={1.4} style={styles.caption}>
        {caption}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    marginTop: 8,
  },
  pictures: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 20,
    marginHorizontal: 'auto',
    paddingHorizontal: 2,
    width: '100%',
    maxWidth: columnWidth,
  },
  picturesBeside: {
    marginTop: 0,
    maxWidth: undefined,
    paddingHorizontal: 40,
  },
  picture: {
    flex: 1,
  },
  sheet: {
    aspectRatio: 2 / 3,
  },
  image: {
    flex: 1,
  },
  caption: {
    marginTop: 14,
    textAlign: 'center',
  },
  section: {
    marginTop: 20,
  },
  fact: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 8,
  },
  value: {
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
});
