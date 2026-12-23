import React, {
  createContext,
  Dispatch,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { Stroke } from '@/api/types';
import { useSession } from '@/lib/session';
import { readStored, useStoredLater, writeStored } from '@/lib/stored';

export const NEW_DRAWING = 'new';

type Operation = { type: 'stroke'; stroke: Stroke } | { type: 'clear'; cleared: Stroke[] };

interface Entry {
  paths: Stroke[];
  original: Stroke[];
  done: Operation[];
  undone: Operation[];
  // The strokes being painted
  sent: Stroke[] | null;
}

type Action =
  | { type: 'start'; id: string; paths: Stroke[] }
  | { type: 'restore'; id: string; paths: Stroke[] }
  | { type: 'draw'; id: string; stroke: Stroke }
  | { type: 'undo'; id: string }
  | { type: 'redo'; id: string }
  | { type: 'clear'; id: string }
  | { type: 'send'; id: string; paths: Stroke[] }
  | { type: 'painted'; id: string }
  | { type: 'discard'; id: string }
  | { type: 'reset' };

const NO_STROKES: Stroke[] = [];
const NO_OPERATIONS: Operation[] = [];
const BLANK: Entry = {
  paths: NO_STROKES,
  original: NO_STROKES,
  done: NO_OPERATIONS,
  undone: NO_OPERATIONS,
  sent: null,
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
  const entry = drawings[action.id] ?? BLANK;
  const update = (changes: Partial<Entry>) => ({ ...drawings, [action.id]: { ...entry, ...changes } });
  const perform = (operation: Operation, changes: Partial<Entry> = {}) =>
    update({
      ...changes,
      paths: apply(entry.paths, operation),
      done: [...entry.done, operation],
      undone: NO_OPERATIONS,
    });

  switch (action.type) {
    case 'start':
      return { ...drawings, [action.id]: { ...BLANK, paths: action.paths, original: action.paths } };
    case 'restore':
      return entry.paths.length > 0 ? drawings : { ...drawings, [action.id]: { ...BLANK, paths: action.paths } };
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
    case 'send':
      return update({ sent: action.paths });
    case 'painted': {
      const { paths, sent } = entry;
      if (sent === null) {
        return drawings;
      }
      if (!sameStrokes(paths, sent)) {
        return update({ original: sent, sent: null });
      }
      // A new drawing starts over, and an edit continues from what was painted
      if (action.id === NEW_DRAWING) {
        return perform({ type: 'clear', cleared: sent }, { original: NO_STROKES, sent: null });
      }
      return { ...drawings, [action.id]: { ...BLANK, paths: sent, original: sent } };
    }
    case 'discard': {
      const { [action.id]: _discarded, ...rest } = drawings;
      return rest;
    }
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

interface Drawings {
  drawings: Record<string, Entry>;
  loaded: boolean;
  dispatch: Dispatch<Action>;
}

const DrawingContext = createContext<Drawings | undefined>(undefined);

// Only the new drawing is kept as a draft; an edit still has the artwork's drawing
const DRAFT = 'drawing-draft';

export function DrawingProvider({ children }: { children: ReactNode }) {
  const [drawings, dispatch] = useReducer(drawingsReducer, {});
  const [loaded, setLoaded] = useState(false);
  const value = useMemo(() => ({ drawings, loaded, dispatch }), [drawings, loaded]);

  useEffect(() => {
    readStored(DRAFT).then((draft) => {
      if (isStrokes(draft) && draft.length > 0) {
        dispatch({ type: 'restore', id: NEW_DRAWING, paths: draft });
      }
      setLoaded(true);
    });
  }, []);

  const newPaths = drawings[NEW_DRAWING]?.paths ?? NO_STROKES;
  useStoredLater(DRAFT, newPaths.length > 0 ? newPaths : null, loaded);

  // Signing out clears the drawings. A session that ended by itself keeps them for signing back in.
  const current = useSession();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (current.status === 'signedIn') {
      wasSignedIn.current = true;
    } else if (current.status === 'signedOut' && wasSignedIn.current) {
      wasSignedIn.current = false;
      if (!current.expired) {
        dispatch({ type: 'reset' });
        writeStored(DRAFT, null);
      }
    }
  }, [current]);

  return <DrawingContext value={value}>{children}</DrawingContext>;
}

export interface Drawing {
  paths: Stroke[];
  // The strokes being painted, which stay when more is drawn
  sent: Stroke[] | null;
  // Once the draft has been read
  loaded: boolean;
  changed: boolean;
  changedSinceSent: boolean;
  canUndo: boolean;
  canRedo: boolean;
  draw: (stroke: Stroke) => void;
  undo: () => void;
  redo: () => void;
  clear: () => void;
  start: (paths?: Stroke[]) => void;
  send: (paths: Stroke[]) => void;
  painted: () => void;
  discard: () => void;
}

export function useDrawing(id: string = NEW_DRAWING): Drawing {
  const context = useContext(DrawingContext);
  if (!context) {
    throw new Error('useDrawing must be used within a DrawingProvider');
  }
  const { drawings, loaded, dispatch } = context;

  const actions = useMemo(
    () => ({
      draw: (stroke: Stroke) => dispatch({ type: 'draw', id, stroke }),
      undo: () => dispatch({ type: 'undo', id }),
      redo: () => dispatch({ type: 'redo', id }),
      clear: () => dispatch({ type: 'clear', id }),
      start: (paths: Stroke[] = NO_STROKES) => dispatch({ type: 'start', id, paths }),
      send: (paths: Stroke[]) => dispatch({ type: 'send', id, paths }),
      painted: () => dispatch({ type: 'painted', id }),
      discard: () => dispatch({ type: 'discard', id }),
    }),
    [dispatch, id],
  );

  const entry = drawings[id] ?? BLANK;
  return {
    paths: entry.paths,
    sent: entry.sent,
    loaded,
    changed: !sameStrokes(entry.paths, entry.original),
    changedSinceSent: !sameStrokes(entry.paths, entry.sent ?? entry.original),
    canUndo: entry.done.length > 0,
    canRedo: entry.undone.length > 0,
    ...actions,
  };
}
