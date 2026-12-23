import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { router, useNavigation, usePathname } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { isInProgress } from '@/api/generations';
import type { ArtworkDetails, GenerationRequest } from '@/api/types';
import { artworkKeys, useArtwork } from '@/hooks/use-artworks';
import { useGenerationFlow, type GenerationFlow } from '@/hooks/use-generation-flow';
import { showAlert } from '@/lib/alerts';
import { NEW_DRAWING, useDrawing, type Drawing, type Words } from '@/lib/drawing';
import { useSession } from '@/lib/session';

type StudioScreen = 'describe' | 'generation';
type StudioAddress = `/studio/${StudioScreen}` | `/studio/${StudioScreen}?artwork=${string}`;

export interface Studio {
  artwork: ArtworkDetails | null;
  status: 'ready' | 'loading' | 'missing';
  drawing: Drawing;
  words: Words;
  setWords: (words: Words) => void;
  flow: GenerationFlow;
  startError: unknown;
  sent: GenerationRequest | null;
  painting: boolean;
  resumed: boolean;
  address: (screen: StudioScreen) => StudioAddress;
  generate: (sketch: string) => void;
  sendAgain: () => void;
}

const StudioContext = createContext<Studio | undefined>(undefined);

interface StudioProviderProps {
  artworkId?: string;
  children: ReactNode;
}

export function StudioProvider({ artworkId, children }: StudioProviderProps) {
  const { data, fetchStatus } = useArtwork(artworkId ?? null);
  // Until it's loaded again, an artwork that was just redrawn has its old strokes
  const outdated = useQueryClient().getQueryState(artworkKeys.detail(artworkId ?? ''))?.isInvalidated;
  const session = useSession();
  // The cache is emptied when a session ends by itself, and the drawing has to stay
  const [artwork, setArtwork] = useState<ArtworkDetails | null>(null);
  const signedOut = session.status === 'signedOut' && !session.expired;
  const opened = signedOut ? null : data === undefined || (outdated && !artwork) ? artwork : data;
  if (opened !== artwork) {
    setArtwork(opened);
  }
  const status = !artworkId || artwork ? 'ready' : fetchStatus !== 'idle' ? 'loading' : 'missing';

  const drawing = useDrawing(artworkId);
  const flow = useGenerationFlow(artworkId);
  const { words, leave } = drawing;
  const [sent, setSent] = useState<GenerationRequest | null>(null);
  const [startError, setStartError] = useState<unknown>(null);

  const start = useEffectEvent(() => {
    if (artwork) {
      const { description, title, style, paths } = artwork;
      drawing.start(paths, { description: description ?? '', title, style });
    } else {
      drawing.start();
    }
  });
  // Only once per artwork, or a refetch would overwrite the edits
  const loadedId = artworkId ? artwork?.id : NEW_DRAWING;
  useEffect(() => {
    if (loadedId) {
      start();
      return leave;
    }
  }, [loadedId, leave]);

  const send = (request: GenerationRequest) => {
    setSent(request);
    drawing.send(request.paths, {
      description: request.description,
      title: request.title,
      style: request.style ?? null,
    });
    setStartError(null);
    flow.reset();
    flow.start(request, {
      onStarted: ({ id }, certain) => (certain ? drawing.started(id) : drawing.failed(null)),
      onError: (error) => {
        drawing.failed('generation_failed');
        setStartError(error);
      },
    });
  };

  const painting = flow.isStarting || (flow.generation !== null && isInProgress(flow.generation));
  const value: Studio = {
    artwork,
    status,
    drawing,
    words,
    setWords: drawing.describe,
    flow,
    startError,
    // Seen while the studio closes
    sent: signedOut ? null : sent,
    painting,
    resumed: sent === null && painting,
    // With the artwork, for when a browser reloads the screen
    address: (screen) =>
      artworkId ? `/studio/${screen}?artwork=${encodeURIComponent(artworkId)}` : `/studio/${screen}`,
    generate: (sketch) =>
      send({
        sketch,
        description: words.description.trim(),
        title: words.title.trim(),
        style: words.style ?? undefined,
        paths: drawing.paths,
        artworkId,
      }),
    sendAgain: () => {
      if (sent) {
        send(sent);
      }
    },
  };

  return <StudioContext value={value}>{children}</StudioContext>;
}

export function useStudio(): Studio {
  const context = useContext(StudioContext);
  if (!context) {
    throw new Error('useStudio must be used within a StudioProvider');
  }
  return context;
}

// Opens the painting found running from an earlier visit, and any painting once it ends
export function useOpenPainting(): void {
  const navigation = useNavigation<{ navigate: (screen: 'generation', params?: { artwork: string }) => void }>();
  const { artwork, flow, resumed, startError } = useStudio();
  const status = flow.generation?.status;
  const ended = status === 'succeeded' || status === 'failed' || Boolean(startError);
  const reason = ended ? 'ended' : resumed ? 'resumed' : null;

  // With the colors open on top, router.push would open a second studio
  const open = useEffectEvent(() => navigation.navigate('generation', artwork ? { artwork: artwork.id } : undefined));
  useEffect(() => {
    if (reason) {
      // The navigator drops what a screen opens while it is still mounting
      const timer = setTimeout(() => open(), 0);
      return () => clearTimeout(timer);
    }
  }, [reason]);
}

// A reload or a link can open a screen that has nothing to show
export function useStartAtCanvas(): void {
  const pathname = usePathname();
  const { artwork, status, drawing, flow, sent } = useStudio();
  const settled = status === 'ready' && drawing.loaded && !flow.isChecking;

  const startAtCanvas = useEffectEvent(() => {
    const nothingPainted = pathname === '/studio/generation' && sent === null && flow.generation === null;
    const nothingDrawn = pathname === '/studio/describe' && artwork === null && drawing.paths.length === 0;
    if (nothingPainted || nothingDrawn) {
      router.dismissTo(artwork ? { pathname: '/studio', params: { artwork: artwork.id } } : '/studio');
    }
  });
  useEffect(() => {
    if (settled) {
      startAtCanvas();
    }
  }, [settled]);
}

export function useLeaveStudio(): () => void {
  const navigation = useNavigation();
  return () => navigation.getParent()?.goBack();
}

// Asks first when a change would be lost. Leaves for `next`, or back to where the studio was opened.
export function useCloseStudio(next?: () => void): () => void {
  const { artwork, drawing } = useStudio();
  const leave = useLeaveStudio();
  const close = next ?? leave;
  // A new drawing is kept as a draft
  const unsaved = artwork !== null && drawing.unsaved;

  return () => {
    if (!unsaved) {
      close();
      return;
    }
    showAlert('Discard your changes?', 'The artwork keeps the drawing and the words it has.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: close },
    ]);
  };
}
