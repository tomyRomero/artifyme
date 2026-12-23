import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React, { type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Stroke } from '@/api/types';
import { DrawingProvider, useDrawing, type Drawing, type Words } from '@/lib/drawing';
import { session } from '@/lib/session';
import { fakeResponse, fakeTokens, store, storedValue, testQueryClient } from '@/test-utils';
import { generation } from '@/test-utils/studio';

const WORDS: Words = { description: 'a comfy couch', title: 'Couch', style: null };

function stroke(color: string): Stroke {
  return { path: ['M1,1 ', '2,2 '], color, size: 4 };
}

function renderDrawings() {
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <DrawingProvider>{children}</DrawingProvider>
    </QueryClientProvider>
  );
  return renderHook(() => ({ fresh: useDrawing(), edit: useDrawing('a1') }), { wrapper });
}

describe('useDrawing', () => {
  it('draws, undoes and redoes', async () => {
    const { result } = await renderDrawings();

    await act(async () => {
      result.current.fresh.draw(stroke('#000000'));
      result.current.fresh.draw(stroke('#FF0000'));
    });
    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#000000', '#FF0000']);
    expect(result.current.fresh.canRedo).toBe(false);

    await act(async () => result.current.fresh.undo());
    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#000000']);
    expect(result.current.fresh.canRedo).toBe(true);

    await act(async () => result.current.fresh.redo());
    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#000000', '#FF0000']);
    expect(result.current.fresh.canRedo).toBe(false);
  });

  it('undoes a clear, bringing every stroke back', async () => {
    const { result } = await renderDrawings();
    await act(async () => {
      result.current.fresh.draw(stroke('#000000'));
      result.current.fresh.draw(stroke('#FF0000'));
    });

    await act(async () => result.current.fresh.clear());
    expect(result.current.fresh.paths).toEqual([]);

    await act(async () => result.current.fresh.undo());
    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#000000', '#FF0000']);

    await act(async () => result.current.fresh.redo());
    expect(result.current.fresh.paths).toEqual([]);
  });

  it('forgets what could be redone once something new is drawn', async () => {
    const { result } = await renderDrawings();
    await act(async () => {
      result.current.fresh.draw(stroke('#000000'));
      result.current.fresh.undo();
    });
    expect(result.current.fresh.canRedo).toBe(true);

    await act(async () => result.current.fresh.draw(stroke('#0000FF')));

    expect(result.current.fresh.canRedo).toBe(false);
    await act(async () => result.current.fresh.redo());
    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#0000FF']);
  });

  it('undoes back to where the drawing started, and no further', async () => {
    const { result } = await renderDrawings();
    await act(async () => result.current.edit.start([stroke('#000000')]));
    expect(result.current.edit.canUndo).toBe(false);

    await act(async () => result.current.edit.draw(stroke('#FF0000')));
    expect(result.current.edit.canUndo).toBe(true);
    await act(async () => {
      result.current.edit.undo();
      result.current.edit.undo();
    });

    expect(result.current.edit.paths.map((s) => s.color)).toEqual(['#000000']);
    expect(result.current.edit.canUndo).toBe(false);
  });

  it('ignores a stroke without points', async () => {
    const { result } = await renderDrawings();

    await act(async () => result.current.fresh.draw({ path: [], color: '#000000', size: 4 }));

    expect(result.current.fresh.paths).toEqual([]);
  });

  it('counts an edit as changed only while its strokes differ from the artwork', async () => {
    const original = [stroke('#000000')];
    const { result } = await renderDrawings();
    await act(async () => result.current.edit.start(original));
    expect(result.current.edit.changed).toBe(false);

    await act(async () => result.current.edit.clear());
    expect(result.current.edit.changed).toBe(true);

    await act(async () => result.current.edit.leave());
    await act(async () => result.current.edit.start(original));
    await act(async () => result.current.edit.draw(stroke('#FF0000')));
    expect(result.current.edit.changed).toBe(true);

    await act(async () => result.current.edit.undo());
    expect(result.current.edit.changed).toBe(false);

    await act(async () => result.current.edit.leave());
    await act(async () => result.current.edit.start([]));
    await act(async () => {
      result.current.edit.undo();
      result.current.edit.redo();
      result.current.edit.clear();
    });
    expect(result.current.edit.changed).toBe(false);
    expect(result.current.edit.canUndo).toBe(false);
  });

  it('keeps a new drawing apart from an edit, and forgets the edit when it closes', async () => {
    const { result } = await renderDrawings();
    await act(async () => result.current.fresh.draw(stroke('#00FF00')));

    await act(async () => result.current.edit.start([stroke('#000000')]));
    await act(async () => result.current.edit.clear());
    await act(async () => result.current.edit.leave());

    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#00FF00']);
    expect(result.current.edit.paths).toEqual([]);
    expect(result.current.edit.changed).toBe(false);
  });

  it('opens an artwork with its own lines when a stroke or words came after its studio closed', async () => {
    const { result } = await renderDrawings();
    await act(async () => {
      result.current.edit.start([stroke('#000000')], WORDS);
      result.current.edit.leave();
      result.current.edit.draw(stroke('#FF0000'));
      result.current.edit.describe({ ...WORDS, title: 'Late' });
    });

    await act(async () => result.current.edit.start([stroke('#000000')], WORDS));

    expect(result.current.edit.paths).toEqual([stroke('#000000')]);
    expect(result.current.edit.words).toEqual(WORDS);
  });
});

describe('a drawing that is being painted', () => {
  let paintings = 0;

  beforeEach(async () => {
    process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
    global.fetch = (async (url: string) =>
      fakeResponse(200, generation({ id: url.split('/').at(-1), status: 'succeeded' }))) as typeof fetch;
    await session.save(fakeTokens());
  });

  afterEach(async () => {
    await session.signOut();
  });

  // The server has it, and says that it's done
  async function paint(drawing: () => Drawing) {
    paintings += 1;
    await act(async () => drawing().started(`g${paintings}`));
    await waitFor(() => expect(drawing().sent).toBeNull());
  }

  it('starts a new drawing over once it is painted', async () => {
    const { result } = await renderDrawings();
    await act(async () => result.current.fresh.draw(stroke('#000000')));

    await act(async () => result.current.fresh.send(result.current.fresh.paths, result.current.fresh.words));
    expect(result.current.fresh.paths).toHaveLength(1);
    await paint(() => result.current.fresh);

    expect(result.current.fresh.paths).toEqual([]);
  });

  it('brings the painted sketch back with undo, beneath a line that was being drawn as it finished', async () => {
    const { result } = await renderDrawings();
    await act(async () => result.current.fresh.draw(stroke('#000000')));
    await act(async () => result.current.fresh.send(result.current.fresh.paths, result.current.fresh.words));
    await paint(() => result.current.fresh);
    await act(async () => result.current.fresh.draw(stroke('#FF0000')));

    await act(async () => {
      result.current.fresh.undo();
      result.current.fresh.undo();
    });

    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#000000']);
  });

  it('keeps everything when more was drawn in the meantime, with its undo steps', async () => {
    const { result } = await renderDrawings();
    await act(async () => result.current.fresh.draw(stroke('#000000')));
    await act(async () => result.current.fresh.send(result.current.fresh.paths, result.current.fresh.words));

    await act(async () => result.current.fresh.draw(stroke('#FF0000')));
    await paint(() => result.current.fresh);

    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#000000', '#FF0000']);
    await act(async () => result.current.fresh.undo());
    expect(result.current.fresh.paths.map((s) => s.color)).toEqual(['#000000']);
  });

  it('leaves a drawing alone that this launch never sent', async () => {
    const { result } = await renderDrawings();
    await act(async () => result.current.fresh.draw(stroke('#000000')));

    await paint(() => result.current.fresh);

    expect(result.current.fresh.paths).toHaveLength(1);
  });

  it('counts an edit as unchanged from what was painted, not from where it started', async () => {
    const { result } = await renderDrawings();
    await act(async () => result.current.edit.start([stroke('#000000')]));
    await act(async () => result.current.edit.draw(stroke('#FF0000')));
    await act(async () => result.current.edit.send(result.current.edit.paths, result.current.edit.words));

    await paint(() => result.current.edit);
    expect(result.current.edit.paths).toHaveLength(2);
    expect(result.current.edit.changed).toBe(false);

    await act(async () => result.current.edit.send(result.current.edit.paths, result.current.edit.words));
    await act(async () => result.current.edit.draw(stroke('#0000FF')));
    await paint(() => result.current.edit);
    expect(result.current.edit.paths).toHaveLength(3);
    expect(result.current.edit.changed).toBe(true);
    await act(async () => result.current.edit.undo());
    expect(result.current.edit.changed).toBe(false);
  });
});

describe('the draft of a new drawing', () => {
  const DRAFT = 'drawing-draft';

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  async function renderWithDraft() {
    const rendered = await renderDrawings();
    await act(async () => {});
    return rendered;
  }

  it('is kept on the phone a second after the drawing changes', async () => {
    const { result } = await renderWithDraft();

    await act(async () => result.current.fresh.draw(stroke('#000000')));
    expect(storedValue(DRAFT)).toBeUndefined();

    await act(async () => jest.advanceTimersByTime(1000));
    expect(storedValue(DRAFT)).toMatchObject({ paths: [stroke('#000000')] });
  });

  it('comes back with its words when the app opens again', async () => {
    const first = await renderWithDraft();
    await act(async () => {
      first.result.current.fresh.draw(stroke('#000000'));
      first.result.current.fresh.describe(WORDS);
    });
    await act(async () => jest.advanceTimersByTime(1000));
    await first.unmount();

    const { result } = await renderWithDraft();

    expect(result.current.fresh.paths).toEqual([stroke('#000000')]);
    expect(result.current.fresh.words).toEqual(WORDS);
  });

  it('comes back without words from a version that kept only the strokes', async () => {
    store(DRAFT, [stroke('#FF0000')]);

    const { result } = await renderWithDraft();

    expect(result.current.fresh.paths).toEqual([stroke('#FF0000')]);
    expect(result.current.fresh.words).toEqual({ description: '', title: '', style: null });
  });

  it('comes back when the app opens again, without its undo steps', async () => {
    store(DRAFT, { paths: [stroke('#FF0000')], words: WORDS });

    const { result } = await renderWithDraft();

    expect(result.current.fresh.paths).toEqual([stroke('#FF0000')]);
    expect(result.current.fresh.changed).toBe(true);
    expect(result.current.fresh.canUndo).toBe(false);
  });

  it('is removed once the drawing is empty', async () => {
    store(DRAFT, [stroke('#FF0000')]);
    const { result } = await renderWithDraft();

    await act(async () => result.current.fresh.clear());
    await act(async () => jest.advanceTimersByTime(1000));

    expect(storedValue(DRAFT)).toBeUndefined();
  });

  it('is saved at once when the app leaves the screen', async () => {
    const addListener = jest.spyOn(AppState, 'addEventListener');
    const { result } = await renderWithDraft();
    const [, onChange] = addListener.mock.calls.at(-1)!;

    await act(async () => result.current.fresh.draw(stroke('#000000')));
    await act(async () => (onChange as (state: AppStateStatus) => void)('background'));

    expect(storedValue(DRAFT)).toMatchObject({ paths: [stroke('#000000')] });
  });

  it("is ignored when it can't be read, or isn't a drawing", async () => {
    store(DRAFT, '[{"path": ["M1,1"');
    const broken = await renderWithDraft();
    expect(broken.result.current.fresh.paths).toEqual([]);

    store(DRAFT, [{ path: 'M1,1', color: '#000000', size: 4 }]);
    const misshapen = await renderWithDraft();
    expect(misshapen.result.current.fresh.paths).toEqual([]);

    store(DRAFT, [{ ...stroke('#000000'), brush: 'crayon' }]);
    const unknownBrush = await renderWithDraft();
    expect(unknownBrush.result.current.fresh.paths).toEqual([]);
  });

  it('keeps the brush of each stroke', async () => {
    store(DRAFT, [
      { ...stroke('#FF0000'), brush: 'pencil' },
      { ...stroke('#00FF00'), brush: null },
    ]);

    const { result } = await renderWithDraft();

    expect(result.current.fresh.paths.map((kept) => kept.brush)).toEqual(['pencil', null]);
  });

  it("isn't kept for an edit, whose artwork still has its drawing", async () => {
    const { result } = await renderWithDraft();

    await act(async () => {
      result.current.edit.start([stroke('#000000')]);
      result.current.edit.draw(stroke('#FF0000'));
    });
    await act(async () => jest.advanceTimersByTime(1000));

    expect(storedValue(DRAFT)).toBeUndefined();
  });
});

describe('what is unsaved', () => {
  it('is a line or a word that differs, not a space, nor what was sent', async () => {
    const { result } = await renderDrawings();
    const edit = () => result.current.edit;
    await act(async () => edit().start([stroke('#000000')], WORDS));
    await act(async () => edit().describe({ ...WORDS, description: 'a comfy couch ' }));
    expect(edit().unsaved).toBe(false);

    await act(async () => edit().describe({ ...WORDS, title: 'Red couch' }));
    expect(edit().unsaved).toBe(true);

    await act(async () => edit().send(edit().paths, edit().words));
    expect(edit().unsaved).toBe(false);
    await act(async () => edit().draw(stroke('#FF0000')));
    expect(edit().unsaved).toBe(true);
  });
});

describe('signing out', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await session.save(fakeTokens());
  });

  afterEach(async () => {
    jest.useRealTimers();
    await session.signOut();
  });

  async function drawBoth() {
    const rendered = await renderDrawings();
    await act(async () => {
      rendered.result.current.fresh.draw(stroke('#000000'));
      rendered.result.current.edit.start([stroke('#FF0000')]);
      rendered.result.current.edit.draw(stroke('#00FF00'));
    });
    await act(async () => jest.advanceTimersByTime(1000));
    expect(storedValue('drawing-draft')).toMatchObject({ paths: [stroke('#000000')] });
    return rendered;
  }

  it('clears every drawing and the saved draft, leaving nothing for whoever signs in next', async () => {
    const { result } = await drawBoth();

    await act(async () => session.signOut());

    expect(result.current.fresh.paths).toEqual([]);
    expect(result.current.fresh.canUndo).toBe(false);
    expect(result.current.edit.paths).toEqual([]);
    expect(storedValue('drawing-draft')).toBeUndefined();
  });

  it('keeps the drawing when the session ends by itself, for the same person signing back in', async () => {
    const { result } = await drawBoth();

    await act(async () => session.expire(session.tokens()!.refresh));

    expect(result.current.fresh.paths).toEqual([stroke('#000000')]);
    expect(storedValue('drawing-draft')).toMatchObject({ paths: [stroke('#000000')] });
  });

  it('drops the draft of a session that ended by itself when someone else signs in, even after a restart', async () => {
    const { unmount } = await drawBoth();
    await act(async () => session.expire(session.tokens()!.refresh));
    await unmount();
    const { result } = await renderDrawings();
    expect(result.current.fresh.paths).toEqual([stroke('#000000')]);

    await act(async () => session.save(fakeTokens('session-2', '2')));

    expect(result.current.fresh.paths).toEqual([]);
    expect(storedValue('drawing-draft')).toBeUndefined();
  });

  it("keeps the drawing when it can't tell who signed in, and still clears it on signing out", async () => {
    const { result } = await drawBoth();
    await act(async () => session.expire(session.tokens()!.refresh));

    await act(async () => session.save({ ...fakeTokens('session-2'), accessToken: 'unreadable' }));
    expect(result.current.fresh.paths).toEqual([stroke('#000000')]);
    await act(async () => session.expire(session.tokens()!.refresh));
    await act(async () => session.save(fakeTokens('session-3')));
    expect(result.current.fresh.paths).toEqual([stroke('#000000')]);

    await act(async () => session.expire(session.tokens()!.refresh));
    await act(async () => session.save({ ...fakeTokens('session-4'), accessToken: 'unreadable' }));
    await act(async () => session.signOut());
    expect(result.current.fresh.paths).toEqual([]);
  });

  it('keeps what a guest drew for whoever signs in, also after a session with nothing drawn', async () => {
    const { result } = await renderDrawings();
    await act(async () => session.expire(session.tokens()!.refresh));
    await act(async () => result.current.fresh.draw(stroke('#000000')));

    await act(async () => session.save(fakeTokens('session-2', '2')));

    expect(result.current.fresh.paths).toEqual([stroke('#000000')]);
  });
});
