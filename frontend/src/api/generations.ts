import { ApiError, request } from './client';
import type { Generation, GenerationRequest } from './types';

const GENERATIONS = '/api/v1/generations';

export function startGeneration(generation: GenerationRequest): Promise<Generation> {
  return request(GENERATIONS, { method: 'POST', body: generation });
}

// null when it doesn't exist or belongs to someone else
export async function getGeneration(id: string, signal?: AbortSignal): Promise<Generation | null> {
  try {
    return await request<Generation>(generationPath(id), { signal });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function getActiveGeneration(signal?: AbortSignal): Promise<Generation | null> {
  return (await request<Generation | undefined>(`${GENERATIONS}/active`, { signal })) ?? null;
}

export function cancelGeneration(id: string): Promise<Generation> {
  return request(generationPath(id), { method: 'DELETE' });
}

function generationPath(id: string): string {
  return `${GENERATIONS}/${encodeURIComponent(id)}`;
}

export function isInProgress(generation: Generation): boolean {
  return generation.status === 'queued' || generation.status === 'running';
}
