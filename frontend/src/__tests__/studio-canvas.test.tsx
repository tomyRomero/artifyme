import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Alert, BackHandler, Platform } from 'react-native';
import { type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import CanvasScreen from '@/app/studio';
import type { Stroke } from '@/api/types';
import type { Studio } from '@/lib/studio';
import { STRIP_DURATION_MS } from '@/components/ui/PaperStrip';
import { SUNFLOWERS } from '@/lib/samples';
import { session } from '@/lib/session';
import { fakeTokens, store, testQueryClient } from '@/test-utils';
import { goBack, navigate } from '@/test-utils/router';
import { couch, drag, fakeStudioApi, generation, layOutCanvas, renderInStudio } from '@/test-utils/studio';

// Screen tests live outside src/app/, where every file is a route

jest.mock('expo-router', () => require('@/test-utils/router').expoRouter);

let api: ReturnType<typeof fakeStudioApi>;
let studio: () => Studio;
let queryClient: QueryClient;

beforeAll(() => {
  process.env.EXPO_PUBLIC_DOTNET_API_URL = 'https://api.test';
});

beforeEach(async () => {
  jest.clearAllMocks();
  api = fakeStudioApi();
  global.fetch = api.fetch as unknown as typeof fetch;
  await session.signOut();
});

const drawn = (): Stroke[] => studio().drawing.paths;

async function renderCanvas(artworkId?: string) {
  queryClient = testQueryClient();
  studio = await renderInStudio(<CanvasScreen />, artworkId, queryClient);
  if (artworkId) {
    await waitFor(() => expect(studio().status).toBe('ready'));
  }
  await layOutCanvas();
}

// The gesture's own callbacks, for moments the test helper can't stop at
function drawCallbacks() {
  const { handlers } = getByGestureTestId('draw') as unknown as {
    handlers: Record<
      'onBegin' | 'onUpdate' | 'onFinalize' | 'onTouchesDown' | 'onTouchesMove' | 'onTouchesUp',
      (event: object) => void
    >;
  };
  return handlers;
}

async function press(...names: string[]) {
  for (const name of names) {
    await fireEvent.press(screen.getByRole('button', { name }));
  }
}

const touch = (id: number, x: number, y: number) => ({ id, x, y });

function touches(down: ReturnType<typeof touch>[], changed = down) {
  return { numberOfTouches: down.length, allTouches: down, changedTouches: changed };
}

async function twoFingerTap() {
  await act(async () =>
    fireGestureHandler(getByGestureTestId('two-finger-tap'), [
      { state: State.BEGAN },
      { state: State.ACTIVE },
      { state: State.END },
    ]),
  );
}

describe('the canvas', () => {
  it('draws a smoothed stroke in artboard units, added to the drawing when the finger lifts', async () => {
    await renderCanvas();

    await drag([5, 5], [5.2, 5], [55, 5]);

    expect(drawn()).toEqual([{ path: ['M10,10', 'Q80,10 95,10', 'L110,10'], color: '#171A21', size: 6 }]);
  });

  it('draws a dot for a tap', async () => {
    await renderCanvas();

    await drag([20, 30]);

    expect(drawn().map((stroke) => stroke.path)).toEqual([['M40,60', 'L40.1,60']]);
  });

  it('shows the stroke while it is drawn, over the earlier ones', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 50]);
    const finger = drawCallbacks();

    await act(async () => {
      finger.onTouchesDown(touches([touch(1, 100, 100)]));
      finger.onBegin({ x: 100, y: 100 });
      finger.onUpdate({ x: 120, y: 100 });
    });

    expect(screen.getAllByTestId('stroke')).toHaveLength(2);
    expect(drawn()).toHaveLength(1);
  });

  it('keeps every point when touches arrive faster than the screen redraws', async () => {
    await renderCanvas();
    const finger = drawCallbacks();

    await act(async () => {
      finger.onBegin({ x: 0, y: 0 });
      finger.onUpdate({ x: 50, y: 0 });
      finger.onUpdate({ x: 100, y: 0 });
      finger.onFinalize({});
    });

    expect(drawn()[0].path).toEqual(['M0,0', 'Q70,0 115.5,0', 'Q161,0 180.5,0', 'L200,0']);
  });

  it('keeps the stroke so far when the system takes the touch away', async () => {
    await renderCanvas();

    await act(async () =>
      fireGestureHandler(getByGestureTestId('draw'), [
        { state: State.BEGAN, x: 5, y: 5 },
        { state: State.ACTIVE, x: 5, y: 5 },
        { x: 55, y: 5 },
        { state: State.CANCELLED },
      ]),
    );
    await drag([5, 100]);

    expect(drawn()).toHaveLength(2);
  });

  it('drops the stroke a finger began when a second finger joins it', async () => {
    await renderCanvas();
    const finger = drawCallbacks();

    await act(async () => {
      finger.onTouchesDown(touches([touch(1, 10, 10)]));
      finger.onBegin({ x: 10, y: 10 });
      finger.onTouchesDown(touches([touch(1, 10, 10), touch(2, 80, 10)], [touch(2, 80, 10)]));
      finger.onUpdate({ x: 60, y: 10 });
    });
    expect(screen.queryAllByTestId('stroke')).toHaveLength(0);

    await act(async () => finger.onFinalize({}));
    expect(drawn()).toEqual([]);

    await drag([5, 5], [50, 5]);
    expect(drawn()).toHaveLength(1);
  });

  it('undoes the last stroke with a two-finger tap', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 5]);
    await drag([5, 50], [50, 50]);

    await twoFingerTap();

    expect(drawn()).toHaveLength(1);
  });

  describe('when a second finger lands on a stroke that has started', () => {
    // A palm at the bottom, while the first finger draws along the top
    const palm = touch(2, 200, 300);

    async function startStroke() {
      await renderCanvas();
      const finger = drawCallbacks();
      await act(async () => {
        finger.onTouchesDown(touches([touch(1, 10, 10)]));
        finger.onBegin({ x: 10, y: 10, numberOfPointers: 1 });
        finger.onUpdate({ x: 60, y: 10, numberOfPointers: 1 });
        finger.onTouchesDown(touches([touch(1, 60, 10), palm], [palm]));
        // With two fingers down, the point is halfway between them
        finger.onUpdate({ x: 130, y: 155, numberOfPointers: 2 });
      });
      return finger;
    }

    it('keeps drawing with the first one, and undoes nothing', async () => {
      const finger = await startStroke();

      await act(async () => {
        finger.onTouchesMove(touches([touch(1, 100, 10), palm], [touch(1, 100, 10)]));
        finger.onTouchesUp(touches([touch(1, 100, 10)], [palm]));
        finger.onUpdate({ x: 110, y: 10, numberOfPointers: 1 });
        finger.onTouchesUp(touches([], [touch(1, 110, 10)]));
        finger.onFinalize({});
      });
      await twoFingerTap();

      expect(drawn().map((stroke) => stroke.path)).toEqual([
        ['M20,20', 'Q90,20 128.5,20', 'Q167,20 185.6,20', 'Q204.1,20 212.1,20', 'L220,20'],
      ]);
    });

    it('ends the stroke when the first one lifts, and draws nothing with the second', async () => {
      const finger = await startStroke();

      await act(async () => {
        finger.onTouchesUp(touches([palm], [touch(1, 60, 10)]));
        finger.onUpdate({ x: 200, y: 300, numberOfPointers: 1 });
      });
      expect(drawn()).toHaveLength(1);
      await act(async () => {
        finger.onTouchesUp(touches([], [palm]));
        finger.onFinalize({});
      });

      expect(drawn().map((stroke) => stroke.path)).toEqual([['M20,20', 'Q90,20 105,20', 'L120,20']]);
    });

    it('draws again with a new finger while the second one still rests', async () => {
      const finger = await startStroke();

      await act(async () => {
        finger.onTouchesUp(touches([palm], [touch(1, 60, 10)]));
        finger.onTouchesDown(touches([palm, touch(3, 10, 50)], [touch(3, 10, 50)]));
        finger.onUpdate({ x: 105, y: 175, numberOfPointers: 2 });
        finger.onTouchesMove(touches([palm, touch(3, 60, 50)], [touch(3, 60, 50)]));
        finger.onTouchesUp(touches([palm], [touch(3, 60, 50)]));
        finger.onTouchesUp(touches([], [palm]));
        finger.onFinalize({});
      });
      await twoFingerTap();

      expect(drawn().map((stroke) => stroke.path)).toEqual([
        ['M20,20', 'Q90,20 105,20', 'L120,20'],
        ['M20,100', 'Q90,100 105,100', 'L120,100'],
      ]);
    });

    it('undoes with the next two-finger tap, whose fingers iOS reports in one event', async () => {
      const finger = await startStroke();
      await act(async () => {
        finger.onTouchesUp(touches([], [touch(1, 60, 10), palm]));
        finger.onFinalize({});
      });
      expect(drawn()).toHaveLength(1);

      await act(async () => finger.onTouchesDown(touches([touch(1, 40, 40), touch(2, 80, 40)])));
      await twoFingerTap();

      expect(drawn()).toEqual([]);
    });
  });

  it('undoes nothing when two fingers pinch', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 5]);
    const fingers = drawCallbacks();

    await act(async () => {
      fingers.onTouchesDown(touches([touch(1, 100, 100), touch(2, 140, 100)]));
      fingers.onTouchesMove(touches([touch(1, 80, 100), touch(2, 160, 100)]));
    });
    await twoFingerTap();

    expect(drawn()).toHaveLength(1);
  });

  it('undoes when the two fingers of a tap wobble', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 5]);
    const fingers = drawCallbacks();

    await act(async () => {
      fingers.onTouchesDown(touches([touch(1, 100, 100), touch(2, 140, 100)]));
      fingers.onTouchesMove(touches([touch(1, 103, 100), touch(2, 138, 101)]));
    });
    await twoFingerTap();

    expect(drawn()).toEqual([]);
  });

  it('tells screen readers what the canvas is and how much is on it', async () => {
    await renderCanvas();
    expect(screen.getByLabelText('Drawing canvas').props.accessibilityValue).toEqual({ text: 'Empty' });

    await drag([5, 5], [50, 5]);

    expect(screen.getByLabelText('Drawing canvas').props.accessibilityValue).toEqual({ text: '1 stroke' });
  });
});

describe('the canvas tools', () => {
  it("erases by drawing in the artboard's white", async () => {
    await renderCanvas();

    await fireEvent.press(screen.getByRole('button', { name: 'Eraser' }));
    await drag([5, 5], [50, 5]);

    expect(drawn()[0].color).toBe('#FFFFFF');
    expect(screen.getByRole('button', { name: 'Eraser' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Pen' })).not.toBeSelected();
  });

  it('keeps the brush each stroke was drawn with, leaving the pen unwritten', async () => {
    await renderCanvas();

    await drag([5, 5], [50, 5]);
    await fireEvent.press(screen.getByRole('button', { name: 'Pencil' }));
    await drag([5, 50], [50, 50]);
    await fireEvent.press(screen.getByRole('button', { name: 'Marker' }));
    await drag([5, 90], [50, 90]);

    expect(drawn().map((stroke) => stroke.brush)).toEqual([undefined, 'pencil', 'marker']);
    expect(screen.getByRole('button', { name: 'Marker' })).toBeSelected();
  });

  it('draws a shape from corner to corner, showing it while it is dragged', async () => {
    await renderCanvas();
    await press('Shapes', 'Rectangle');
    const { onBegin, onUpdate, onFinalize } = drawCallbacks();

    await act(async () => onBegin({ x: 10, y: 10 }));
    await act(async () => onUpdate({ x: 30, y: 20 }));
    await act(async () => onUpdate({ x: 60, y: 40 }));
    expect(screen.getAllByTestId('stroke')).toHaveLength(1);
    expect(drawn()).toEqual([]);
    await act(async () => onFinalize({}));

    expect(drawn()).toEqual([{ path: ['M20,20', 'L120,20', 'L120,80', 'L20,80', 'Z'], color: '#171A21', size: 6 }]);
    expect(screen.getByLabelText('Drawing canvas')).toHaveProp(
      'accessibilityHint',
      'Drag to draw a rectangle. Tap with two fingers to undo.',
    );
    expect(screen.getByRole('button', { name: 'Shapes' })).toBeSelected();
  });

  it("doesn't draw a shape from a tap", async () => {
    await renderCanvas();
    await press('Shapes', 'Ellipse');

    await drag([20, 20], [21, 21]);

    expect(drawn()).toEqual([]);
  });

  it('shows a guide grid on the canvas, but not in the sketch or its strokes', async () => {
    await renderCanvas();
    expect(screen.queryByTestId('guide-grid')).toBeNull();

    await press('Shapes', 'Guide grid');

    // Only the canvas has it, not the sketch sent to the model
    expect(screen.getAllByTestId('guide-grid', { includeHiddenElements: true })).toHaveLength(1);
    await press('Shapes');
    expect(screen.getByRole('button', { name: 'Guide grid' })).toBeSelected();
    expect(studio().drawing.paths).toEqual([]);
  });

  it('keeps the guide grid over a stroke while it is drawn, so erasing never hides it', async () => {
    await renderCanvas();
    await press('Shapes', 'Guide grid', 'Eraser');

    await act(async () => drawCallbacks().onBegin({ x: 10, y: 10 }));

    const layers = screen
      .getByTestId('artboard')
      .children.map((layer) => (typeof layer === 'string' ? layer : layer.props.testID));
    expect(layers.indexOf('guide-grid')).toBeGreaterThan(layers.indexOf('live-stroke'));
    expect(layers.indexOf('live-stroke')).toBeGreaterThan(-1);
  });

  it('draws with the line and the color picked', async () => {
    await renderCanvas();
    expect(screen.getByRole('button', { name: 'Medium line' })).toBeSelected();

    await press('Thick line', 'Crimson');
    await drag([5, 5], [50, 5]);

    expect(drawn()[0]).toMatchObject({ size: 14, color: '#B8304F' });
    expect(screen.getByRole('button', { name: 'Thick line' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Crimson' })).toBeSelected();
  });

  it('opens every color from the crayon in use', async () => {
    await renderCanvas();

    await press('All colors');

    expect(router.push).toHaveBeenCalledWith('/palette');
  });

  it('undoes and redoes with the buttons, which are off when there is nothing to undo or redo', async () => {
    await renderCanvas();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
    await drag([5, 5], [50, 5]);

    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(drawn()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Redo' }));
    expect(drawn()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
  });

  it('clears from the eraser without asking, and offers to undo it', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 5]);
    await drag([5, 50], [50, 50]);

    await press('Eraser', 'Eraser', 'Clear the paper');
    expect(drawn()).toEqual([]);
    const note = screen.getByTestId('paper-strip');
    expect(within(note).getByText('Paper cleared')).toBeTruthy();

    await fireEvent.press(within(note).getByRole('button', { name: 'Undo' }));
    expect(drawn()).toHaveLength(2);
    expect(screen.queryByText('Paper cleared')).toBeNull();
  });

  it('is felt when the tool changes, not when the one in use is tapped', async () => {
    await renderCanvas();

    await fireEvent.press(screen.getByRole('button', { name: 'Pen' }));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Eraser' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('drops the note about clearing once something new is drawn', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 5]);
    await press('Eraser', 'Eraser', 'Clear the paper');

    await drag([5, 50], [50, 50]);

    expect(screen.queryByText('Paper cleared')).toBeNull();
  });

  it('moves on to describing the sketch, once there is one', async () => {
    await renderCanvas();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    await drag([5, 5], [50, 5]);
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));

    expect(router.push).toHaveBeenCalledWith('/studio/describe');
  });
});

describe('the tip about undoing', () => {
  const TIP = 'Tap with two fingers to undo';
  const loadPreferences = () => act(async () => {});

  it('shows after the first stroke, for a moment', async () => {
    await renderCanvas();
    await loadPreferences();
    expect(screen.queryByText(TIP)).toBeNull();

    jest.useFakeTimers();
    await drag([5, 5], [50, 5]);
    expect(screen.getByText(TIP)).toBeTruthy();

    await act(async () => jest.advanceTimersByTime(STRIP_DURATION_MS));
    expect(screen.queryByText(TIP)).toBeNull();
    jest.useRealTimers();
  });

  it('goes once two fingers have undone something', async () => {
    await renderCanvas();
    await loadPreferences();
    await drag([5, 5], [50, 5]);

    await act(async () =>
      fireGestureHandler(getByGestureTestId('two-finger-tap'), [
        { state: State.BEGAN },
        { state: State.ACTIVE },
        { state: State.END },
      ]),
    );
    await drag([5, 5], [50, 5]);

    expect(screen.queryByText(TIP)).toBeNull();
  });

  it('stays gone on later launches', async () => {
    store('preferences', { undoTipSeen: true });

    await renderCanvas();
    await loadPreferences();
    await drag([5, 5], [50, 5]);

    expect(screen.queryByText(TIP)).toBeNull();
  });
});

describe('starting from the sample', () => {
  const SAMPLE = { name: 'Start from a sample' };

  it('puts a whole drawing on the paper, for whoever cannot draw one', async () => {
    await renderCanvas();

    await fireEvent.press(screen.getByRole('button', SAMPLE));

    expect(drawn()).toEqual(SUNFLOWERS);
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(screen.queryByRole('button', SAMPLE)).toBeNull();
  });

  it('is offered only before the first line', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 5]);
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));

    expect(screen.queryByRole('button', SAMPLE)).toBeNull();
  });
});

describe('when the session ends while an artwork is redrawn', () => {
  beforeEach(async () => {
    await session.save(fakeTokens());
    api.artwork = couch;
    await renderCanvas('a1');
    await drag([5, 5], [50, 5]);
  });

  // The app clears the cache with every session that ends
  async function endSession(end: () => Promise<void>) {
    await act(async () => {
      await end();
      queryClient.clear();
    });
  }

  it('keeps the drawing, and more can be drawn, until the owner is signed in again', async () => {
    await endSession(() => session.expire(session.tokens()!.refresh));
    await drag([5, 50], [50, 50]);
    expect(drawn()).toHaveLength(3);

    await act(async () => session.save(fakeTokens('session-2')));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await drag([5, 90], [50, 90]);

    expect(studio().status).toBe('ready');
    expect(studio().artwork?.id).toBe('a1');
    expect(drawn()).toHaveLength(4);
  });

  it('clears the drawing when the owner signed out', async () => {
    await endSession(() => session.signOut());

    expect(studio().artwork).toBeNull();
    expect(drawn()).toEqual([]);
  });
});

describe('leaving the canvas', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('closes a new sketch without asking, keeping it as a draft', async () => {
    await renderCanvas();
    await drag([5, 5], [50, 5]);

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(goBack).toHaveBeenCalled();
    expect(drawn()).toHaveLength(1);
  });

  it('asks before discarding changes to an artwork', async () => {
    await session.save(fakeTokens());
    api.artwork = couch;
    const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderCanvas('a1');
    await drag([5, 5], [50, 5]);

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(goBack).not.toHaveBeenCalled();
    const [title, , buttons] = confirm.mock.calls[0];
    expect(title).toBe('Discard your changes?');

    await act(async () => buttons!.find((button) => button.text === 'Discard')!.onPress!());
    expect(goBack).toHaveBeenCalled();
  });

  it('asks before discarding changed words', async () => {
    await session.save(fakeTokens());
    api.artwork = couch;
    const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderCanvas('a1');
    await act(async () => studio().setWords({ ...studio().words, title: 'Red couch' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(goBack).not.toHaveBeenCalled();
    expect(confirm.mock.calls[0][0]).toBe('Discard your changes?');
  });

  it("asks before Android's back button discards them too", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await session.save(fakeTokens());
    api.artwork = couch;
    const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderCanvas('a1');
    await drag([5, 5], [50, 5]);

    await act(async () => {
      expect((listen.mock.calls.at(-1)![1] as () => boolean)()).toBe(true);
    });

    expect(goBack).not.toHaveBeenCalled();
    expect(confirm.mock.calls[0][0]).toBe('Discard your changes?');
  });

  it("closes an artwork that wasn't changed without asking", async () => {
    await session.save(fakeTokens());
    api.artwork = couch;
    await renderCanvas('a1');
    expect(drawn()).toEqual(couch.paths);

    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(goBack).toHaveBeenCalled();
  });

  it('opens on the progress of a sketch still painting from before', async () => {
    await session.save(fakeTokens());
    api.active = generation({ status: 'running', step: 5 });

    await renderCanvas();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('generation', undefined));
  });

  it("opens a sketch that couldn't be sent while more is drawn", async () => {
    await session.save(fakeTokens());
    await renderCanvas();
    await drag([5, 5], [50, 5]);
    api.refuseStart = new TypeError('Network request failed');

    await act(async () => studio().generate('data:image/png;base64,AAAA'));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('generation', undefined));
  });

  it.each([
    ['is painted', generation({ status: 'succeeded', artworkId: 'a1' })],
    ['fails', generation({ status: 'failed', error: 'interrupted' })],
  ])('opens a sketch that %s while another is drawn', async (_outcome, ended) => {
    await session.save(fakeTokens());
    api.active = generation({ status: 'running', step: 24 });
    await renderCanvas();
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    await drag([5, 5], [50, 5]);

    api.active = ended;

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(navigate).toHaveBeenLastCalledWith('generation', undefined);
    expect(drawn()).toHaveLength(1);
  });
});
