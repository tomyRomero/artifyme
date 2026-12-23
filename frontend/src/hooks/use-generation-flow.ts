import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getArtwork } from '@/api/artworks';
import { cancelGeneration, getActiveGeneration, getGeneration, isInProgress, startGeneration } from '@/api/generations';
import { ApiError } from '@/api/client';
import type { Generation, GenerationRequest } from '@/api/types';
import { session, useSession, type Session } from '@/lib/session';
import { artworkKeys } from './use-artworks';

export const POLL_INTERVAL_MS = 1000;
export const ACTIVE_POLL_INTERVAL_MS = 2000;

// In a browser that is offline, React Query would wait without a word; a failed request can be shown
const EVEN_OFFLINE = { networkMode: 'always' } as const;

export const generationKeys = {
  active: ['generations', 'active'] as const,
  detail: (id: string) => ['generations', 'detail', id] as const,
  artwork: (id: string) => ['generations', 'artwork', id] as const,
};

interface StartCallbacks {
  // Not certain when the answer was lost and a new painting is running, which another device can have started
  onStarted?: (generation: Generation, certain: boolean) => void;
  onError?: (error: unknown) => void;
}

export interface GenerationFlow {
  generation: Generation | null;
  // The painting as it was last seen, for when it fails
  lastPreview: string | null;
  // Until it's known whether a painting is already running
  isChecking: boolean;
  pollFailed: boolean;
  start: (request: GenerationRequest, callbacks?: StartCallbacks) => void;
  isStarting: boolean;
  cancel: (callbacks?: { onError?: (error: unknown) => void }) => void;
  isCancelling: boolean;
  reset: () => void;
}

export function useGenerationFlow(artworkId?: string): GenerationFlow {
  const queryClient = useQueryClient();
  const current = useSession();
  const { status } = current;
  const signedIn = status === 'signedIn';
  const [id, setId] = useState<string | null>(null);

  const active = useQuery({
    queryKey: generationKeys.active,
    queryFn: ({ signal }) => getActiveGeneration(signal),
    enabled: signedIn && id === null,
    ...EVEN_OFFLINE,
  });

  // Only pick up this screen's own generation; a new drawing has no artworkId yet.
  // Once something was sent from here, whatever else is running isn't it.
  const [sentOne, setSentOne] = useState(false);
  const found = active.data;
  if (id === null && !sentOne && found && (found.artworkId ?? undefined) === artworkId) {
    setId(found.id);
  }

  const followed = useQuery({
    ...generationQuery(queryClient, id),
    initialData: found?.id === id ? found : undefined,
    enabled: signedIn && id !== null,
    refetchInterval: (query) => (query.state.data && !isInProgress(query.state.data) ? false : POLL_INTERVAL_MS),
  });
  const generation = id === null ? null : (followed.data ?? null);

  const [seen, setSeen] = useState<{ id: string; preview: string } | null>(null);
  if (generation?.preview && (generation.id !== seen?.id || generation.preview !== seen.preview)) {
    setSeen({ id: generation.id, preview: generation.preview });
  }

  useRefreshOnceEnded(generation);

  const starting = useMutation({
    ...EVEN_OFFLINE,
    // Callbacks given to `mutate` are lost when the studio is closed first
    mutationFn: ({ request }: { request: GenerationRequest; sender: Session } & StartCallbacks) => startOrFind(request),
    onError: (error, { onError }) => onError?.(error),
    onSuccess: ({ started, certain }, { sender, onStarted }) => {
      // Someone else can be signed in by now
      if (session.get() !== sender) {
        return;
      }
      queryClient.setQueryData(generationKeys.detail(started.id), started);
      queryClient.setQueryData(generationKeys.active, started);
      setId(started.id);
      onStarted?.(started, certain);
    },
  });

  const cancelling = useMutation({
    ...EVEN_OFFLINE,
    mutationFn: cancelGeneration,
    onSuccess: (ended) => queryClient.setQueryData(generationKeys.detail(ended.id), ended),
  });

  return {
    generation,
    lastPreview: generation !== null && seen?.id === generation.id ? seen.preview : null,
    isChecking: status === 'loading' || (signedIn && id === null && active.isPending),
    pollFailed: followed.isError,
    start: (request, callbacks) => {
      setSentOne(true);
      starting.mutate({ request, sender: current, ...callbacks });
    },
    isStarting: starting.isPending,
    cancel: (callbacks) => {
      if (id !== null) {
        cancelling.mutate(id, { onError: (error) => callbacks?.onError?.(error) });
      }
    },
    isCancelling: cancelling.isPending,
    reset: () => {
      setId(null);
      starting.reset();
      cancelling.reset();
    },
  };
}

async function startOrFind(request: GenerationRequest): Promise<{ started: Generation; certain: boolean }> {
  try {
    return { started: await startGeneration(request), certain: true };
  } catch (error) {
    // Without an answer, it may have arrived all the same
    const unanswered = error instanceof ApiError && error.status === 0;
    const running = unanswered ? await getActiveGeneration().catch(() => null) : null;
    if (running && (running.artworkId ?? undefined) === request.artworkId) {
      return { started: running, certain: running.artworkId !== null };
    }
    throw error;
  }
}

function generationQuery(queryClient: QueryClient, id: string | null) {
  return {
    queryKey: generationKeys.detail(id ?? ''),
    queryFn: async ({ signal }: { signal: AbortSignal }) =>
      (await getGeneration(id!, signal)) ?? lostGeneration(queryClient, id!),
    ...EVEN_OFFLINE,
  };
}

// The server no longer has it, and it will never finish
function lostGeneration(queryClient: QueryClient, id: string): Generation {
  const known = queryClient.getQueryData<Generation>(generationKeys.detail(id))!;
  return { ...known, id, status: 'failed', error: 'generation_failed', position: null };
}

function useRefreshOnceEnded(generation: Generation | null) {
  const queryClient = useQueryClient();
  const status = generation && !isInProgress(generation) ? generation.status : null;

  useEffect(() => {
    if (status === null) {
      return;
    }
    queryClient.setQueryData(generationKeys.active, null);
    if (status === 'succeeded') {
      queryClient.invalidateQueries({ queryKey: artworkKeys.all });
    }
  }, [status, queryClient]);
}

// One painting until it ends, whatever screen is open
export function useGeneration(id: string | null): Generation | null {
  const queryClient = useQueryClient();
  const signedIn = useSession().status === 'signedIn';
  const { data } = useQuery({
    ...generationQuery(queryClient, id),
    enabled: signedIn && id !== null,
    refetchInterval: (query) => (query.state.data && !isInProgress(query.state.data) ? false : ACTIVE_POLL_INTERVAL_MS),
  });
  const generation = id === null ? null : (data ?? null);
  useRefreshOnceEnded(generation);
  return generation;
}

// Keyed by the generation, since a redrawn artwork's own cache still has the old image
export function useGenerationArtwork(generation: Generation | null) {
  const signedIn = useSession().status === 'signedIn';
  const artworkId = generation?.status === 'succeeded' ? generation.artworkId : null;
  return useQuery({
    queryKey: generationKeys.artwork(generation?.id ?? ''),
    queryFn: ({ signal }) => getArtwork(artworkId!, signal),
    enabled: signedIn && artworkId !== null,
  });
}

export function useActiveGeneration(): Generation | null {
  const queryClient = useQueryClient();
  const signedIn = useSession().status === 'signedIn';
  const active = useQuery({
    queryKey: generationKeys.active,
    queryFn: ({ signal }) => getActiveGeneration(signal),
    enabled: signedIn,
    refetchInterval: (query) => (query.state.data ? ACTIVE_POLL_INTERVAL_MS : false),
  });

  const current = active.data ?? null;
  const wasActive = useRef(false);
  useEffect(() => {
    if (current) {
      wasActive.current = true;
    } else if (wasActive.current) {
      wasActive.current = false;
      // Opened again, a redrawn artwork would show the painting it had before
      queryClient.removeQueries({ queryKey: artworkKeys.details, type: 'inactive' });
      queryClient.invalidateQueries({ queryKey: artworkKeys.all });
    }
  }, [current, queryClient]);

  return signedIn ? current : null;
}
