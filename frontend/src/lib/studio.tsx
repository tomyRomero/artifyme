import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { router, useNavigation, usePathname } from 'expo-router';
import { isInProgress } from '@/api/generations';
import type { ArtworkDetails, GenerationRequest } from '@/api/types';
import { useArtwork } from '@/hooks/use-artworks';
import { useGenerationFlow, type GenerationFlow } from '@/hooks/use-generation-flow';
import { showAlert } from '@/lib/alerts';
import { useDrawing, type Drawing } from '@/lib/drawing';
import { useSession } from '@/lib/session';

export interface Words {
  description: string;
  title: string;
  style: string | null;
}

const NO_WORDS: Words = { description: '', title: '', style: null };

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
  const editing = useArtwork(artworkId ?? null);
  const session = useSession();
  // The cache is emptied when a session ends by itself, and the drawing has to stay
  const [artwork, setArtwork] = useState<ArtworkDetails | null>(null);
  const signedOut = session.status === 'signedOut' && !session.expired;
  const opened = signedOut ? null : editing.data === undefined ? artwork : editing.data;
  if (opened !== artwork) {
    setArtwork(opened);
  }
  const status =
    !artworkId || artwork ? 'ready' : editing.isPending && editing.fetchStatus !== 'idle' ? 'loading' : 'missing';

  const drawing = useDrawing(artworkId);
  const flow = useGenerationFlow(artworkId);
  const [words, setWords] = useState<Words>(NO_WORDS);
  const [sent, setSent] = useState<GenerationRequest | null>(null);
  const [startError, setStartError] = useState<unknown>(null);

  // Only once per artwork, or a refetch would overwrite the edits
  const [wordsFor, setWordsFor] = useState<string | null>(null);
  if (artwork && wordsFor !== artwork.id) {
    setWordsFor(artwork.id);
    setWords({ description: artwork.description ?? '', title: artwork.title, style: artwork.style });
  }
  const startEditing = useEffectEvent(() => {
    if (artwork) {
      drawing.start(artwork.paths);
    }
    return drawing.discard;
  });
  const loadedId = artwork?.id;
  useEffect(() => {
    if (loadedId) {
      return startEditing();
    }
  }, [loadedId]);

  const { painted } = drawing;
  const succeeded = flow.generation?.status === 'succeeded' ? flow.generation.id : null;
  useEffect(() => {
    if (succeeded) {
      painted();
    }
  }, [succeeded, painted]);

  const send = (request: GenerationRequest) => {
    setSent(request);
    drawing.send(request.paths);
    setStartError(null);
    flow.reset();
    flow.start(request, { onError: setStartError });
  };

  const painting = flow.isStarting || (flow.generation !== null && isInProgress(flow.generation));
  const value: Studio = {
    artwork,
    status,
    drawing,
    words,
    setWords,
    flow,
    startError,
    sent,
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
        // Redraws the artwork just made, instead of making a second one
        send({ ...sent, artworkId: flow.generation?.artworkId ?? sent.artworkId });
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

// Asks first when a change would be lost. Leaves for `next`, or back to where the studio was opened.
export function useCloseStudio(next?: () => void): () => void {
  const navigation = useNavigation();
  const { artwork, drawing, painting } = useStudio();
  const close = next ?? (() => navigation.getParent()?.goBack());
  // A new drawing is kept as a draft, and what is being painted will be the artwork's drawing
  const unsaved = artwork !== null && (painting ? drawing.changedSinceSent : drawing.changed);

  return () => {
    if (!unsaved) {
      close();
      return;
    }
    showAlert('Discard your changes?', 'The artwork keeps the drawing it has.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: close },
    ]);
  };
}
