import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isInProgress } from '@/api/generations';
import type { ArtworkDetails } from '@/api/types';
import { Scribble } from '@/components/artwork/Scribble';
import { WaitingLine } from '@/components/artwork/WaitingLine';
import { Sketch } from '@/components/canvas/Sketch';
import { LoadError } from '@/components/shared/LoadError';
import SignedImage from '@/components/shared/SignedImage';
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  Icon,
  PaperStrip,
  Screen,
  ScreenHeader,
  screenTop,
  Sheet,
} from '@/components/ui';
import { POLL_INTERVAL_MS, useGenerationArtwork } from '@/hooks/use-generation-flow';
import { useHaptics } from '@/lib/haptics';
import { useNotificationSupport, useTurnOnNotifications } from '@/lib/notifications';
import { usePreferences } from '@/lib/preferences';
import { stageOf, stageProgress, stageText, type Problem, type Stage } from '@/lib/generation-stage';
import { useCloseStudio, useStudio } from '@/lib/studio';
import { paint } from '@/theme/colors';
import { gutter, minTouchTarget, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function GenerationScreen() {
  const studio = useStudio();
  const { flow } = studio;
  const insets = useSafeAreaInsets();
  const close = useCloseStudio();
  const [stopFailed, setStopFailed] = useState(false);
  const stage = stageOf(flow.generation, studio.startError);
  const artwork = useGenerationArtwork(flow.generation);

  const leave = useEffectEvent(() => {
    flow.reset();
    router.back();
  });
  useEffect(() => {
    if (stage.kind === 'cancelled') {
      leave();
    }
  }, [stage.kind]);

  useMilestones(stage, Boolean(artwork.data));

  return (
    <Screen
      wall="painting"
      scroll
      padded={false}
      edges={['top', 'bottom']}
      header={
        <ScreenHeader onLeave={close} leaveLabel={studio.artwork ? 'Back' : 'Back to My drawings'}>
          {flow.generation && isInProgress(flow.generation) && (
            <Button
              variant="paper"
              label="Stop"
              loading={flow.isCancelling}
              onPress={() => {
                setStopFailed(false);
                flow.cancel({ onError: () => setStopFailed(true) });
              }}
              style={styles.stop}
            />
          )}
        </ScreenHeader>
      }
      over={
        stopFailed && (
          <View pointerEvents="box-none" style={[styles.strip, { top: screenTop(insets) + minTouchTarget + 8 }]}>
            <PaperStrip message="Couldn't stop it. It may be about to finish." onHide={() => setStopFailed(false)} />
          </View>
        )
      }
    >
      {artwork.data === null ? (
        <EmptyState
          title="This drawing isn't here"
          body="It was deleted after it was painted."
          action={{ label: 'Close', onPress: close }}
        />
      ) : artwork.isError ? (
        <LoadError
          title="Your painting is saved, but it can't be shown yet"
          error={artwork.error}
          onRetry={() => artwork.refetch()}
        />
      ) : stage.kind === 'failed' ? (
        <ProblemCard problem={stage.problem} />
      ) : stage.kind === 'sending' || stage.kind === 'queued' ? (
        <Waiting stage={stage} />
      ) : (
        <Painting stage={stage} artwork={artwork.data ?? null} />
      )}
    </Screen>
  );
}

function Waiting({ stage }: { stage: Stage }) {
  const { drawing, sent, flow } = useStudio();
  const { height } = useWindowDimensions();
  const support = useNotificationSupport().data;
  const { artworkNotifications } = usePreferences();
  const turnOn = useTurnOnNotifications();
  const notifying = support?.available === true && support.allowed && artworkNotifications;
  const sketchHeight = Math.min(345, height * 0.395);
  const sketchWidth = (sketchHeight * 2) / 3;

  return (
    <View style={styles.fill}>
      <Sheet tilt={-2} style={[styles.waitingSketch, { width: sketchWidth }]}>
        <Sketch strokes={sent?.paths ?? drawing.paths} width={sketchWidth} height={sketchHeight} />
      </Sheet>
      <WaitingLine ahead={stage.kind === 'queued' ? (stage.ahead ?? 0) : 0} />
      <Status title={stageText(stage)} style={styles.waitingStatus}>
        {flow.pollFailed ? (
          <CannotCheck />
        ) : (
          <AppText variant="callout" style={styles.centered}>
            {notifying ? "You'll get a notification when it's ready." : 'Yours starts by itself. You can leave.'}
          </AppText>
        )}
      </Status>
      {support?.available === true && support.canAsk && !notifying && (
        <Button size="lg" icon="bell" label="Notify me when it’s ready" onPress={turnOn} style={styles.action} />
      )}
    </View>
  );
}

function Painting({ stage, artwork }: { stage: Stage; artwork: ArtworkDetails | null }) {
  const { drawing, sent, flow } = useStudio();
  const openArtwork = useCloseStudio(() => {
    if (artwork) {
      router.dismissTo({ pathname: '/artwork/[id]', params: { id: artwork.id, from: 'painting' } });
    }
  });
  const { width, height } = useWindowDimensions();
  const paperWidth = Math.min(width * 0.8, height * 0.3685);
  const paperHeight = paperWidth * 1.5;
  const progress = stageProgress(stage);

  return (
    <View style={styles.fill}>
      <Sheet style={styles.paper}>
        <View
          accessible={!artwork}
          accessibilityRole="progressbar"
          accessibilityLabel="Coloring it in"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <Scribble
            sketch={<Sketch strokes={sent?.paths ?? drawing.paths} width={paperWidth} height={paperHeight} />}
            painting={flow.generation?.preview ?? null}
            progress={progress}
            paceMs={POLL_INTERVAL_MS}
            width={paperWidth}
            color={paint.crayon}
            crayon
          />
        </View>
        {artwork && (
          <SignedImage
            url={artwork.aiImageUrl}
            accessible
            accessibilityRole="image"
            accessibilityLabel="The finished painting"
            transition={400}
            style={StyleSheet.absoluteFill}
          />
        )}
      </Sheet>
      {artwork ? (
        <>
          <Status title="All colored in">
            <AppText variant="strong" style={styles.centered}>
              Saved in My drawings
            </AppText>
          </Status>
          <Button size="lg" label="Open it" onPress={openArtwork} style={styles.action} />
        </>
      ) : (
        <Status title={stage.kind === 'done' ? stageText(stage) : 'Coloring it in'}>
          {stage.kind === 'painting' && stage.total > 0 && (
            <AppText variant="strong" style={[styles.centered, styles.steps]}>
              Step {stage.step} of {stage.total}
            </AppText>
          )}
          {flow.pollFailed ? (
            <CannotCheck />
          ) : (
            <AppText variant="callout" style={[styles.centered, styles.advice]}>
              Go do something else. It keeps coloring.
            </AppText>
          )}
        </Status>
      )}
    </View>
  );
}

function CannotCheck() {
  return (
    <Banner
      tone="offline"
      message="Can't check on your painting right now. It carries on, and shows here once ArtifyMe answers."
    />
  );
}

function Status({ title, style, children }: { title: string; style?: object; children: ReactNode }) {
  return (
    <View style={[styles.status, style]}>
      <AppText variant="title1" accessibilityRole="header" style={styles.centered}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

function ProblemCard({ problem }: { problem: Problem }) {
  const studio = useStudio();
  const { colors } = useTheme('painting');
  const describe = {
    label: 'Change the description',
    onPress: () => {
      studio.flow.reset();
      router.dismissTo(studio.address('describe'));
    },
  };

  const primary = (() => {
    switch (problem.action) {
      case 'sign-in':
        return { label: 'Sign in', onPress: () => router.push('/login') };
      case 'describe':
        return describe;
      case 'retry':
        return studio.sent ? { label: 'Try again', onPress: studio.sendAgain } : null;
    }
  })();

  const editSketch = () => {
    studio.flow.reset();
    router.dismissAll();
  };

  return (
    <View style={styles.problem}>
      <Icon name={problem.icon} size={48} color={colors.inkMuted} />
      <View style={styles.problemWords}>
        <AppText variant="title2" accessibilityRole="header" style={styles.centered}>
          {problem.title}
        </AppText>
        <AppText color="inkMuted" style={styles.centered}>
          {problem.message}
        </AppText>
      </View>
      <View style={styles.problemActions}>
        {primary && <Button size="lg" label={primary.label} onPress={primary.onPress} />}
        {problem.reword && <Button variant="text" label={describe.label} onPress={describe.onPress} />}
        <Button
          variant={primary ? 'text' : 'primary'}
          size={primary ? 'md' : 'lg'}
          label="Edit the sketch"
          onPress={editSketch}
        />
      </View>
    </View>
  );
}

// Announce milestones only, not every step
function useMilestones(stage: Stage, ready: boolean) {
  const haptic = useHaptics();
  const announced = useRef<string | null>(null);
  const progress = stageProgress(stage);
  const milestone = ready
    ? 'All colored in. Saved in My drawings.'
    : stage.kind === 'queued'
      ? 'In line'
      : stage.kind === 'painting'
        ? progress >= 0.5
          ? 'Halfway there'
          : 'Coloring it in'
        : stage.kind === 'failed'
          ? stage.problem.title
          : null;

  const announce = useEffectEvent((words: string) => {
    AccessibilityInfo.announceForAccessibility(words);
    if (ready) {
      haptic('success');
    } else if (stage.kind === 'failed') {
      haptic('failure');
    }
  });
  useEffect(() => {
    if (milestone && milestone !== announced.current) {
      announced.current = milestone;
      announce(milestone);
    }
  }, [milestone]);
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  stop: {
    marginRight: -4,
  },
  strip: {
    position: 'absolute',
    left: gutter,
    right: gutter,
  },
  centered: {
    textAlign: 'center',
  },
  paper: {
    alignSelf: 'center',
    marginTop: 18,
  },
  status: {
    gap: 4,
    marginTop: 61,
    marginBottom: 20,
    paddingHorizontal: gutter,
  },
  steps: {
    fontVariant: ['tabular-nums'],
  },
  advice: {
    marginTop: 8,
  },
  waitingSketch: {
    alignSelf: 'center',
    marginTop: 18,
    marginBottom: 35,
  },
  waitingStatus: {
    gap: 8,
    marginTop: 24,
  },
  // At the bottom, unless large text pushes it further down
  action: {
    marginTop: 'auto',
    marginHorizontal: gutter,
  },
  problem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    paddingHorizontal: gutter,
  },
  problemWords: {
    alignSelf: 'stretch',
    gap: spacing.md,
  },
  problemActions: {
    alignSelf: 'stretch',
    gap: spacing.sm,
  },
});
