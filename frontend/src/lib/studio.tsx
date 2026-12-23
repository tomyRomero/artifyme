import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { useNavigation } from 'expo-router';
import { isInProgress } from '@/api/generations';
import type { ArtworkDetails, GenerationRequest } from '@/api/types';
import { useArtwork } from '@/hooks/use-artworks';
import { useGenerationFlow, type GenerationFlow } from '@/hooks/use-generation-flow';
import { showAlert } from '@/lib/alerts';
import { useDrawing, type Drawing } from '@/lib/drawing';

export interface Words {
  description: string;
  title: string;
  style: string | null;
}

const NO_WORDS: Words = { description: '', title: '', style: null };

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
  const artwork = artworkId ? (editing.data ?? null) : null;
  const status =
    !artworkId || artwork ? 'ready' : editing.isPending && editing.fetchStatus !== 'idle' ? 'loading' : 'missing';

  const drawing = useDrawing(artworkId);
  const flow = useGenerationFlow(artworkId);
  const [words, setWords] = useState<Words>(NO_WORDS);
  const [sent, setSent] = useState<GenerationRequest | null>(null);
  const [startError, setStartError] = useState<unknown>(null);

  // Once per artwork: a refetch must not overwrite the edits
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
  const navigation = useNavigation<{ navigate: (screen: 'generation') => void }>();
  const { flow, resumed, startError } = useStudio();
  const status = flow.generation?.status;
  const ended = status === 'succeeded' || status === 'failed' || Boolean(startError);
  const reason = ended ? 'ended' : resumed ? 'resumed' : null;

  // Not router.push: with the colors open on top, that opens a second studio
  const open = useEffectEvent(() => navigation.navigate('generation'));
  useEffect(() => {
    if (reason) {
      // The navigator drops what a screen opens while it is still mounting
      const timer = setTimeout(() => open(), 0);
      return () => clearTimeout(timer);
    }
  }, [reason]);
}

export function useCloseStudio(): () => void {
  const navigation = useNavigation();
  const { artwork, drawing, painting } = useStudio();
  const close = () => navigation.getParent()?.goBack();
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
