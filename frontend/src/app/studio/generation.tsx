import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isInProgress } from '@/api/generations';
import type { ArtworkDetails } from '@/api/types';
import { Scribble } from '@/components/artwork/Scribble';
import { WaitingLine } from '@/components/artwork/WaitingLine';
import { Sketch } from '@/components/canvas/Sketch';
import { SnappedCrayon } from '@/components/canvas/SnappedCrayon';
import { LoadError } from '@/components/shared/LoadError';
import SignedImage from '@/components/shared/SignedImage';
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  MarkSheet,
  PaperStrip,
  Screen,
  ScreenHeader,
  screenTop,
  Sheet,
  SideBySide,
} from '@/components/ui';
import { useBackButton } from '@/hooks/use-back-button';
import { useBeside, useLargeText, useRoom, useTablet, useUprightTablet } from '@/hooks/use-room';
import { POLL_INTERVAL_MS, useGenerationArtwork } from '@/hooks/use-generation-flow';
import { useHaptics } from '@/lib/haptics';
import { useNotificationSupport, useTurnOnNotifications } from '@/lib/notifications';
import { usePreferences } from '@/lib/preferences';
import { stageOf, stageProgress, stageText, type Problem, type Stage } from '@/lib/generation-stage';
import { useSession } from '@/lib/session';
import { useCloseStudio, useStudio } from '@/lib/studio';
import { paint } from '@/theme/colors';
import { gutter, minTouchTarget } from '@/theme/tokens';

export default function GenerationScreen() {
  const studio = useStudio();
  const { flow } = studio;
  const insets = useSafeAreaInsets();
  const close = useCloseStudio();
  const [stopFailed, setStopFailed] = useState(false);
  const signedIn = useSession().status === 'signedIn';
  const stage = stageOf(flow.generation, studio.startError, signedIn);
  const artwork = useGenerationArtwork(flow.generation);
  const failed = stage.kind === 'failed';
  const beside = useBeside();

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
  useBackButton(close, useIsFocused());

  return (
    <Screen
      title={stageText(stage)}
      wall="painting"
      scroll
      wide
      padded={false}
      edges={['top', 'bottom']}
      header={
        <ScreenHeader close={failed} onLeave={close} leaveLabel={studio.artwork ? 'Back' : 'Back to My drawings'}>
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
      footer={failed && !beside && <WaysOn problem={stage.problem} />}
      over={
        stopFailed && (
          <View pointerEvents="box-none" style={[styles.strip, { top: screenTop(insets) + minTouchTarget + 8 }]}>
            <PaperStrip message="Couldn’t stop it. It may be about to finish." onHide={() => setStopFailed(false)} />
          </View>
        )
      }
    >
      {artwork.data === null ? (
        <EmptyState
          picture={<MarkSheet mark="question" tilt={-4} />}
          title="This drawing isn’t here"
          body="It was deleted after it was painted."
          action={{ label: 'Close', onPress: close }}
        />
      ) : artwork.isError ? (
        <LoadError
          title="Your painting is saved, but it can’t be shown yet"
          error={artwork.error}
          onRetry={() => artwork.refetch()}
        />
      ) : stage.kind === 'failed' ? (
        <Failed problem={stage.problem} />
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
  const offering = support?.available === true && support.canAsk && !notifying;
  const beside = useBeside();
  // Next to the words it is where the painting will be, and as large
  const besideWidth = usePaperWidth();
  const upright = useUprightTablet();
  const aboveWidth = ((upright ? height - 550 : height * 0.3947) * 2) / 3;
  const sketchWidth = beside ? besideWidth : aboveWidth;
  const line = <WaitingLine ahead={stage.kind === 'queued' ? (stage.ahead ?? 0) : 0} />;

  const picture = (
    <>
      <Sheet tilt={beside ? 0 : -2} style={[!beside && styles.waitingSketch, { width: sketchWidth }]}>
        <Sketch strokes={sent?.paths ?? drawing.paths} width={sketchWidth} height={sketchWidth * 1.5} />
      </Sheet>
      {!beside && line}
    </>
  );

  return (
    <SideBySide padded middle={support !== undefined && !offering} picture={picture}>
      {beside && line}
      <Status title={stageText(stage)} aside={beside} style={[styles.waitingStatus, beside && styles.underShelf]}>
        {flow.pollFailed ? (
          <CannotCheck />
        ) : (
          <AppText variant="callout" style={!beside && styles.centered}>
            {notifying ? 'You’ll get a notification when it’s ready.' : 'Yours starts by itself. You can leave.'}
          </AppText>
        )}
      </Status>
      {offering && (
        <View style={[styles.action, beside && styles.actionBeside]}>
          <Button size="lg" icon="bell" label="Notify me when it’s ready" onPress={turnOn} />
        </View>
      )}
    </SideBySide>
  );
}

function Painting({ stage, artwork }: { stage: Stage; artwork: ArtworkDetails | null }) {
  const { drawing, sent, flow } = useStudio();
  const openArtwork = useCloseStudio(() => {
    if (artwork) {
      router.dismissTo({ pathname: '/artwork/[id]', params: { id: artwork.id, from: 'painting' } });
    }
  });
  const paperWidth = usePaperWidth();
  const paperHeight = paperWidth * 1.5;
  const beside = useBeside();
  const align = beside ? undefined : styles.centered;
  const progress = stageProgress(stage);

  const paper = (
    <Sheet style={[styles.paper, beside && styles.paperBeside]}>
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
  );

  return (
    <SideBySide padded picture={paper}>
      {artwork ? (
        <>
          <Status title="All colored in" aside={beside}>
            <AppText variant="strong" style={align}>
              Saved in My drawings
            </AppText>
          </Status>
          <View style={[styles.action, beside && styles.actionBeside]}>
            <Button size="lg" label="Open it" onPress={openArtwork} />
          </View>
        </>
      ) : (
        <Status title={stage.kind === 'done' ? stageText(stage) : 'Coloring it in'} aside={beside}>
          {stage.kind === 'painting' && stage.total > 0 && (
            <AppText variant="strong" style={[align, styles.steps]}>
              Step {stage.step} of {stage.total}
            </AppText>
          )}
          {flow.pollFailed ? (
            <CannotCheck />
          ) : (
            <AppText variant="callout" style={[align, styles.advice]}>
              Go do something else. It keeps coloring.
            </AppText>
          )}
        </Status>
      )}
    </SideBySide>
  );
}

// What the header, and the words where they are below it, leave
function usePaperWidth(): number {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const beside = useBeside();
  const space = height - insets.top - insets.bottom - (beside ? 140 : 295);
  return Math.min(width * (beside ? 0.4 : 0.8), Math.max(120, space / 1.5));
}

function CannotCheck() {
  return (
    <Banner
      tone="offline"
      message="Can’t check on your painting right now. It carries on, and shows here once ArtifyMe answers."
    />
  );
}

interface StatusProps {
  title: string;
  // Next to the picture, where the words start at the left
  aside?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

function Status({ title, aside = false, style, children }: StatusProps) {
  return (
    <View style={[styles.status, aside && styles.statusBeside, style]}>
      <AppText variant="title1" accessibilityRole="header" style={!aside && styles.centered}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Failed({ problem }: { problem: Problem }) {
  const { drawing, sent, flow } = useStudio();
  const beside = useBeside();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // What the header, the words and two or three buttons leave
  const words = (problem.reword ? 498 : 370) + (useLargeText() ? 200 : 0);
  const space = height - insets.top - insets.bottom - words;
  const largest = Math.min(width * 0.62, useTablet() ? space / 1.5 - 60 : height * 0.286, space / 1.5);
  const paperWidth = beside ? Math.min(width * 0.3, (height - 300) / 1.7) : Math.max(90, largest);
  const room = useRoom();
  const { generation } = flow;
  const broken = problem.picture === 'broken';

  const picture =
    problem.picture === 'offline' ? (
      <View style={[styles.paper, { marginTop: 88 * room }]}>
        <MarkSheet mark="noConnection" tilt={4} />
      </View>
    ) : (
      <View style={styles.paper} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Sheet tilt={-2}>
          <Scribble
            sketch={<Sketch strokes={sent?.paths ?? drawing.paths} width={paperWidth} height={paperWidth * 1.5} />}
            painting={flow.lastPreview}
            progress={broken && generation?.totalSteps ? generation.step / generation.totalSteps : 0}
            paceMs={0}
            width={paperWidth}
            color={paint.crayon}
          />
        </Sheet>
        {broken && (
          <View style={[styles.snapped, { left: paperWidth * 0.064, top: paperWidth * 1.176 }]}>
            <SnappedCrayon width={paperWidth * 0.92} />
          </View>
        )}
      </View>
    );

  return (
    <SideBySide padded picture={picture}>
      <Status title={problem.title} aside={beside} style={[styles.problem, !beside && { marginTop: 61 * room }]}>
        <AppText color="inkMuted" balanced style={!beside && styles.centered}>
          {problem.message}
        </AppText>
      </Status>
      {beside && <WaysOn problem={problem} />}
    </SideBySide>
  );
}

function WaysOn({ problem }: { problem: Problem }) {
  const studio = useStudio();

  const changeWords = () => {
    studio.flow.reset();
    router.dismissTo(studio.address('describe'));
  };
  const redraw = () => {
    studio.flow.reset();
    router.dismissAll();
  };

  return (
    <View style={styles.waysOn}>
      {problem.action === 'sign-in' && <Button size="lg" label="Sign in" onPress={() => router.push('/login')} />}
      {problem.action === 'retry' && studio.sent && <Button size="lg" label="Try again" onPress={studio.sendAgain} />}
      {(problem.action === 'describe' || problem.reword) && (
        <Button
          size="lg"
          variant={problem.reword ? 'secondary' : 'primary'}
          label="Change the words"
          onPress={changeWords}
        />
      )}
      <Button size="lg" variant="secondary" label="Redraw" onPress={redraw} />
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
  paperBeside: {
    marginTop: 0,
  },
  status: {
    gap: 4,
    marginTop: 61,
    marginBottom: 20,
  },
  statusBeside: {
    marginTop: 0,
    marginBottom: 24,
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
  underShelf: {
    marginTop: 28,
  },
  // At the bottom, unless large text pushes it further down
  action: {
    marginTop: 'auto',
  },
  actionBeside: {
    marginTop: 0,
  },
  snapped: {
    position: 'absolute',
  },
  problem: {
    gap: 8,
  },
  waysOn: {
    gap: 12,
  },
});
