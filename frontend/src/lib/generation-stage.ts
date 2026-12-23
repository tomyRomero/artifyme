import { ApiError } from '@/api/client';
import type { Generation, GenerationError } from '@/api/types';
import { comingTime } from '@/lib/time';

export type Stage =
  | { kind: 'sending' }
  | { kind: 'queued'; ahead: number | null }
  | { kind: 'painting'; step: number; total: number }
  | { kind: 'done'; artworkId: string }
  | { kind: 'failed'; problem: Problem }
  | { kind: 'cancelled' };

export interface Problem {
  // A painting that broke off, only the sketch, or no connection
  picture: 'broken' | 'sketch' | 'offline';
  title: string;
  message: string;
  action: 'retry' | 'describe' | 'sign-in';
  // Offered too, for when the words might be the cause
  reword?: boolean;
}

export function stageOf(generation: Generation | null, startError: unknown, signedIn = false): Stage {
  if (startError) {
    return { kind: 'failed', problem: startProblem(startError, signedIn) };
  }
  if (generation === null) {
    return { kind: 'sending' };
  }
  switch (generation.status) {
    case 'queued':
      return { kind: 'queued', ahead: generation.position };
    case 'running':
      return { kind: 'painting', step: generation.step, total: generation.totalSteps };
    case 'succeeded':
      return generation.artworkId
        ? { kind: 'done', artworkId: generation.artworkId }
        : { kind: 'failed', problem: generationProblem('generation_failed') };
    case 'failed':
      return { kind: 'failed', problem: generationProblem(generation.error) };
    case 'cancelled':
      return { kind: 'cancelled' };
  }
}

export function stageText(stage: Stage): string {
  switch (stage.kind) {
    case 'sending':
      return 'Sending your sketch…';
    case 'queued':
      return stage.ahead ? `${stage.ahead} ahead of you` : 'You are next';
    case 'painting':
      return stage.total > 0 ? `Coloring it in, step ${stage.step} of ${stage.total}` : 'Coloring it in';
    case 'done':
      return 'All colored in';
    case 'failed':
      return stage.problem.title;
    case 'cancelled':
      return 'Cancelled';
  }
}

export function stageProgress(stage: Stage): number {
  switch (stage.kind) {
    case 'painting':
      return stage.total > 0 ? stage.step / stage.total : 0;
    case 'done':
      return 1;
    default:
      return 0;
  }
}

export function startProblem(error: unknown, signedIn = false): Problem {
  if (!(error instanceof ApiError)) {
    return somethingWrong;
  }
  if (error.status === 401 || error.sessionEnded) {
    if (signedIn) {
      return {
        picture: 'sketch',
        title: 'You’re signed in again',
        message: 'Your sketch is still here.',
        action: 'retry',
      };
    }
    return {
      picture: 'sketch',
      title: 'Please sign in again',
      message: 'Your session has ended. Your sketch will be waiting.',
      action: 'sign-in',
    };
  }
  if (error.status === 0 && !error.timedOut) {
    return {
      picture: 'offline',
      title: 'Can’t reach ArtifyMe',
      message: 'Your sketch is safe.\nCheck your connection.',
      action: 'retry',
    };
  }
  if (error.code === 'image_storage_unavailable') {
    return {
      picture: 'sketch',
      title: 'Paintings can’t be saved right now',
      message: 'The server has nowhere to keep them yet. Your sketch is safe.',
      action: 'retry',
    };
  }
  if (error.status === 0 || error.status >= 500) {
    return {
      picture: 'sketch',
      title: 'That took too long',
      message: 'The painter is slow or away right now. Your sketch is safe. Try again in a moment.',
      action: 'retry',
    };
  }
  if (error.dailyLimit) {
    return {
      picture: 'sketch',
      title: 'That’s all for today',
      message: `You can paint again ${error.retryAt ? comingTime(error.retryAt) : 'tomorrow'}.\nYour sketch is safe.`,
      action: 'retry',
    };
  }
  switch (error.status) {
    case 429:
      return {
        picture: 'sketch',
        title: 'The painter is busy',
        message: 'Lots of sketches are being colored in. Yours is safe. Try again in a minute.',
        action: 'retry',
      };
    case 409:
      return {
        picture: 'sketch',
        title: 'Another one is being colored in',
        message: 'They are painted one at a time. Try again once it’s in My drawings.',
        action: 'retry',
      };
    case 400:
      return {
        picture: 'sketch',
        title: 'That couldn’t be sent',
        message: error.message,
        action: 'describe',
      };
    default:
      return somethingWrong;
  }
}

export function generationProblem(error: GenerationError | null): Problem {
  switch (error) {
    case 'filtered':
      return {
        picture: 'sketch',
        title: 'The safety filter stopped this one',
        message:
          'It sometimes flags harmless drawings. Trying again paints a new version, or you can change the words.',
        action: 'retry',
        reword: true,
      };
    case 'interrupted':
      return {
        picture: 'broken',
        title: 'It stopped partway',
        message: 'The painter had to restart.\nYour sketch is safe.',
        action: 'retry',
      };
    default:
      return somethingWrong;
  }
}

// For the gallery, once the studio is closed
export function unpaintedText(title: string, error: GenerationError): string {
  return error === 'filtered'
    ? `The safety filter stopped “${title}”. Your sketch is safe.`
    : `“${title}” couldn’t be painted. Your sketch is safe.`;
}

const somethingWrong: Problem = {
  picture: 'broken',
  title: 'Something went wrong',
  message: 'It couldn’t be painted. Your sketch is safe.',
  action: 'retry',
};
