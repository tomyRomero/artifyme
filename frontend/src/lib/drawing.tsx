import React, {
  createContext,
  Dispatch,
  ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { router } from 'expo-router';
import { isInProgress } from '@/api/generations';
import type { GenerationError, Stroke } from '@/api/types';
import { useGeneration } from '@/hooks/use-generation-flow';
import { useSession } from '@/lib/session';
import { readStored, useStoredLater, writeStored } from '@/lib/stored';

export const NEW_DRAWING = 'new';

export interface Words {
  description: string;
  title: string;
  style: string | null;
}

const NO_WORDS: Words = { description: '', title: '', style: null };

type Operation = { type: 'stroke'; stroke: Stroke } | { type: 'clear'; cleared: Stroke[] };

interface Sent {
  paths: Stroke[];
  words: Words;
  // Once the server has it
  generationId: string | null;
}

interface Entry {
  paths: Stroke[];
  words: Words;
  original: Stroke[];
  originalWords: Words;
  done: Operation[];
  undone: Operation[];
  // What is being painted
  sent: Sent | null;
  // How many studios show it. A link can open a second one over the first.
  studios: number;
  // Why it wasn't painted with no studio open, until it's opened again
  failed: GenerationError | null;
}

type Action =
  | { type: 'start'; id: string; paths: Stroke[]; words: Words }
  | { type: 'restore'; id: string; paths: Stroke[]; words: Words }
  | { type: 'draw'; id: string; stroke: Stroke }
  | { type: 'undo'; id: string }
  | { type: 'redo'; id: string }
  | { type: 'clear'; id: string }
  | { type: 'describe'; id: string; words: Words }
  | { type: 'send'; id: string; paths: Stroke[]; words: Words }
  | { type: 'started'; id: string; generationId: string }
  | { type: 'painted'; id: string }
  | { type: 'failed'; id: string; error: GenerationError | null }
  | { type: 'dismiss'; id: string }
  | { type: 'leave'; id: string }
  | { type: 'reset' };

const NO_STROKES: Stroke[] = [];
const NO_OPERATIONS: Operation[] = [];
const BLANK: Entry = {
  paths: NO_STROKES,
  words: NO_WORDS,
  original: NO_STROKES,
  originalWords: NO_WORDS,
  done: NO_OPERATIONS,
  undone: NO_OPERATIONS,
  sent: null,
  studios: 0,
  failed: null,
};

function apply(paths: Stroke[], operation: Operation): Stroke[] {
  return operation.type === 'stroke' ? [...paths, operation.stroke] : NO_STROKES;
}

function revert(paths: Stroke[], operation: Operation): Stroke[] {
  return operation.type === 'stroke' ? paths.slice(0, -1) : operation.cleared;
}

function drawingsReducer(drawings: Record<string, Entry>, action: Action): Record<string, Entry> {
  if (action.type === 'reset') {
    return {};
  }
  // Too late, once an artwork's last studio has closed
  if (action.type !== 'start' && action.id !== NEW_DRAWING && !(action.id in drawings)) {
    return drawings;
  }
  const entry = drawings[action.id] ?? BLANK;
  const update = (changes: Partial<Entry>) => ({ ...drawings, [action.id]: { ...entry, ...changes } });
  const remove = () => {
    const { [action.id]: _removed, ...rest } = drawings;
    return rest;
  };
  const perform = (operation: Operation, changes: Partial<Entry> = {}) =>
    update({
      ...changes,
      paths: apply(entry.paths, operation),
      done: [...entry.done, operation],
      undone: NO_OPERATIONS,
    });

  switch (action.type) {
    case 'start':
      // One that is here has lines the artwork doesn't
      return action.id in drawings || action.id === NEW_DRAWING
        ? update({ studios: entry.studios + 1, failed: null })
        : update({
            paths: action.paths,
            words: action.words,
            original: action.paths,
            originalWords: action.words,
            studios: 1,
          });
    case 'restore':
      return entry.paths.length > 0 ? drawings : update({ paths: action.paths, words: action.words });
    case 'draw':
      return action.stroke.path.length === 0 ? drawings : perform({ type: 'stroke', stroke: action.stroke });
    case 'clear':
      return entry.paths.length === 0 ? drawings : perform({ type: 'clear', cleared: entry.paths });
    case 'undo': {
      const operation = entry.done.at(-1);
      return operation
        ? update({
            paths: revert(entry.paths, operation),
            done: entry.done.slice(0, -1),
            undone: [...entry.undone, operation],
          })
        : drawings;
    }
    case 'redo': {
      const operation = entry.undone.at(-1);
      return operation
        ? update({
            paths: apply(entry.paths, operation),
            done: [...entry.done, operation],
            undone: entry.undone.slice(0, -1),
          })
        : drawings;
    }
    case 'describe':
      return update({ words: action.words });
    case 'send':
      return update({ sent: { paths: action.paths, words: action.words, generationId: null } });
    case 'started':
      return entry.sent ? update({ sent: { ...entry.sent, generationId: action.generationId } }) : drawings;
    case 'painted': {
      const { sent } = entry;
      if (sent === null) {
        return drawings;
      }
      if (action.id !== NEW_DRAWING && entry.studios === 0) {
        return remove();
      }
      const painted = { original: sent.paths, originalWords: sent.words, sent: null };
      if (isUnsaved(entry)) {
        return update(painted);
      }
      // A new drawing starts over, and an edit continues from what was painted
      if (action.id === NEW_DRAWING) {
        return perform({ type: 'clear', cleared: sent.paths }, { words: NO_WORDS, original: NO_STROKES, sent: null });
      }
      return update({ ...painted, done: NO_OPERATIONS, undone: NO_OPERATIONS });
    }
    case 'failed':
      return entry.sent ? update({ sent: null, failed: entry.studios === 0 ? action.error : null }) : drawings;
    case 'dismiss':
      return update({ failed: null });
    case 'leave':
      if (entry.studios !== 1) {
        return entry.studios === 0 ? drawings : update({ studios: entry.studios - 1 });
      }
      if (action.id === NEW_DRAWING) {
        return update({ studios: 0, words: entry.paths.length > 0 ? entry.words : NO_WORDS });
      }
      // An edit is over, but what was sent has to come back if it can't be painted
      return entry.sent
        ? update({
            paths: entry.sent.paths,
            words: entry.sent.words,
            done: NO_OPERATIONS,
            undone: NO_OPERATIONS,
            studios: 0,
          })
        : remove();
  }
}

function isStrokes(value: unknown): value is Stroke[] {
  return (
    Array.isArray(value) &&
    value.every(
      (stroke) =>
        Array.isArray(stroke?.path) &&
        stroke.path.every((segment: unknown) => typeof segment === 'string') &&
        typeof stroke.color === 'string' &&
        typeof stroke.size === 'number' &&
        (stroke.brush == null || ['pen', 'pencil', 'marker'].includes(stroke.brush)),
    )
  );
}

// Strokes are never changed in place, so comparing them by identity is enough
function sameStrokes(a: Stroke[], b: Stroke[]): boolean {
  return a.length === b.length && a.every((stroke, index) => stroke === b[index]);
}

function sameWords(a: Words, b: Words): boolean {
  return a.description.trim() === b.description.trim() && a.title.trim() === b.title.trim() && a.style === b.style;
}

// Neither on the server nor on its way there
function isUnsaved({ paths, words, sent, original, originalWords }: Entry): boolean {
  return !sameStrokes(paths, sent?.paths ?? original) || !sameWords(words, sent?.words ?? originalWords);
}

// Nothing on the paper, nor to undo or redo
function isBlank({ paths, done, undone }: Entry): boolean {
  return paths.length === 0 && done.length === 0 && undone.length === 0;
}

interface Draft {
  paths: Stroke[];
  words: Words;
}

function isWords(value: unknown): value is Words {
  const words = value as Partial<Words> | null | undefined;
  return (
    typeof words?.description === 'string' &&
    typeof words.title === 'string' &&
    (words.style === null || typeof words.style === 'string')
  );
}

// Earlier versions kept the strokes alone
function readDraft(value: unknown): Draft | null {
  const { paths, words } = Array.isArray(value) ? { paths: value } : ((value ?? {}) as Partial<Draft>);
  return isStrokes(paths) && paths.length > 0 ? { paths, words: isWords(words) ? words : NO_WORDS } : null;
}

interface Drawings {
  drawings: Record<string, Entry>;
  loaded: boolean;
  dispatch: Dispatch<Action>;
}

const DrawingContext = createContext<Drawings | undefined>(undefined);

// Only the new drawing is kept as a draft; an edit still has the artwork's drawing
const DRAFT = 'drawing-draft';
// Whose drawings are on the phone. A guest's belong to whoever signs in.
const OWNER = 'drawing-owner';

export function DrawingProvider({ children }: { children: ReactNode }) {
  const [drawings, dispatch] = useReducer(drawingsReducer, {});
  const [loaded, setLoaded] = useState(false);
  const value = useMemo(() => ({ drawings, loaded, dispatch }), [drawings, loaded]);
  const owner = useRef<string | null>(null);

  useEffect(() => {
    Promise.all([readStored(DRAFT), readStored(OWNER)]).then(([stored, storedOwner]) => {
      const draft = readDraft(stored);
      if (draft) {
        dispatch({ type: 'restore', id: NEW_DRAWING, ...draft });
        owner.current ??= typeof storedOwner === 'string' ? storedOwner : null;
      }
      setLoaded(true);
    });
  }, []);

  useSentDrawing(drawings, dispatch);

  const { paths, words } = drawings[NEW_DRAWING] ?? BLANK;
  const draft = useMemo(() => (paths.length > 0 ? { paths, words } : null), [paths, words]);
  useStoredLater(DRAFT, draft, loaded);

  // Signing out clears the drawings. After a session that ended by itself, they wait for the same person.
  const current = useSession();
  const changeOwner = useEffectEvent((next: string | null, expired: boolean) => {
    if (owner.current === next || (expired && !Object.values(drawings).every(isBlank))) {
      return;
    }
    // Empty when the token couldn't be read, which doesn't make it someone else
    const unknown = next === '' || (next !== null && owner.current === '');
    if (owner.current !== null && !expired && !unknown) {
      dispatch({ type: 'reset' });
      writeStored(DRAFT, null);
      // An open studio still has what was sent
      if (Object.values(drawings).some(({ studios }) => studios > 0)) {
        router.dismissTo('/');
      }
    }
    owner.current = next;
    writeStored(OWNER, next);
  });
  useEffect(() => {
    if (current.status !== 'loading') {
      const signedIn = current.status === 'signedIn';
      changeOwner(signedIn ? current.userId : null, !signedIn && current.expired);
    }
  }, [current]);

  return <DrawingContext value={value}>{children}</DrawingContext>;
}

// Here and not in the studio, which can be closed long before the painting ends
function useSentDrawing(drawings: Record<string, Entry>, dispatch: Dispatch<Action>) {
  const [id, entry] = Object.entries(drawings).find(([, { sent }]) => sent?.generationId) ?? [];
  const generation = useGeneration(entry?.sent?.generationId ?? null);
  const ended = generation && !isInProgress(generation) ? generation : null;

  useEffect(() => {
    if (id && ended) {
      dispatch(ended.status === 'succeeded' ? { type: 'painted', id } : { type: 'failed', id, error: ended.error });
    }
  }, [id, ended, dispatch]);
}

export interface Drawing {
  paths: Stroke[];
  words: Words;
  // The strokes being painted, which stay when more is drawn
  sent: Stroke[] | null;
  // Once the draft has been read
  loaded: boolean;
  // Whether the strokes differ from the artwork's
  changed: boolean;
  // Whether strokes or words would be lost
  unsaved: boolean;
  canUndo: boolean;
  canRedo: boolean;
  draw: (stroke: Stroke) => void;
  undo: () => void;
  redo: () => void;
  clear: () => void;
  describe: (words: Words) => void;
  start: (paths?: Stroke[], words?: Words) => void;
  send: (paths: Stroke[], words: Words) => void;
  started: (generationId: string) => void;
  // Without an error it's kept, and nothing is said
  failed: (error: GenerationError | null) => void;
  leave: () => void;
}

function useDrawings(): Drawings {
  const context = useContext(DrawingContext);
  if (!context) {
    throw new Error('useDrawing must be used within a DrawingProvider');
  }
  return context;
}

export function useDrawing(id: string = NEW_DRAWING): Drawing {
  const { drawings, loaded, dispatch } = useDrawings();

  const actions = useMemo(
    () => ({
      draw: (stroke: Stroke) => dispatch({ type: 'draw', id, stroke }),
      undo: () => dispatch({ type: 'undo', id }),
      redo: () => dispatch({ type: 'redo', id }),
      clear: () => dispatch({ type: 'clear', id }),
      describe: (words: Words) => dispatch({ type: 'describe', id, words }),
      start: (paths: Stroke[] = NO_STROKES, words: Words = NO_WORDS) => dispatch({ type: 'start', id, paths, words }),
      send: (paths: Stroke[], words: Words) => dispatch({ type: 'send', id, paths, words }),
      started: (generationId: string) => dispatch({ type: 'started', id, generationId }),
      failed: (error: GenerationError | null) => dispatch({ type: 'failed', id, error }),
      leave: () => dispatch({ type: 'leave', id }),
    }),
    [dispatch, id],
  );

  const entry = drawings[id] ?? BLANK;
  return {
    paths: entry.paths,
    words: entry.words,
    sent: entry.sent?.paths ?? null,
    loaded,
    changed: !sameStrokes(entry.paths, entry.original),
    unsaved: isUnsaved(entry),
    canUndo: entry.done.length > 0,
    canRedo: entry.undone.length > 0,
    ...actions,
  };
}

export interface Unpainted {
  artworkId: string | null;
  title: string;
  error: GenerationError;
  dismiss: () => void;
}

// A drawing that failed to be painted after the studio was closed
export function useUnpainted(): Unpainted | null {
  const { drawings, dispatch } = useDrawings();
  for (const [id, { words, failed }] of Object.entries(drawings)) {
    if (failed) {
      return {
        artworkId: id === NEW_DRAWING ? null : id,
        title: words.title,
        error: failed,
        dismiss: () => dispatch({ type: 'dismiss', id }),
      };
    }
  }
  return null;
}

// Whether signing out would lose a drawing
export function useUnfinished(): boolean {
  const { drawings } = useDrawings();
  return Object.values(drawings).some(isUnsaved);
}
