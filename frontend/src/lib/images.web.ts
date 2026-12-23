import { imageCacheKey } from './image-cache-key';

// Not every browser can hand a file to another app
export const canShareImages =
  typeof navigator !== 'undefined' &&
  navigator.canShare?.({ files: [new File([], 'painting.webp', { type: 'image/webp' })] }) === true;
export const SAVE_LABEL = 'Save the painting';
export const SAVED_MESSAGE = 'Saved to your downloads';

export async function shareImage(url: string): Promise<void> {
  try {
    await navigator.share({ files: [await download(url)] });
  } catch (error) {
    // Closing the share sheet counts as an error
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      throw error;
    }
  }
}

export async function saveImage(url: string): Promise<boolean> {
  const file = await download(url);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  // Safari drops a download whose address goes away at once
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
}

async function download(url: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`The image answered ${response.status}`);
  }
  const image = await response.blob();
  return new File([image], imageCacheKey(url).split('/').pop() || 'painting', { type: image.type });
}
