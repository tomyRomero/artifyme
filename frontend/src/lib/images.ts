import { File, Paths } from 'expo-file-system';
import type * as ExpoMediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { imageCacheKey } from './image-cache-key';

export const canShareImages = true;
export const SAVE_LABEL = 'Save to Photos';
export const SAVED_MESSAGE = 'Saved to Photos';

// Not needed until an image is saved
function loadMediaLibrary(): typeof ExpoMediaLibrary {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, not at startup
  return require('expo-media-library');
}

// A signed link would expire within the hour
export async function shareImage(url: string): Promise<void> {
  const file = await download(url);
  await Sharing.shareAsync(file.uri);
}

// False when the phone doesn't allow it
export async function saveImage(url: string): Promise<boolean> {
  const MediaLibrary = loadMediaLibrary();
  const { granted } = await MediaLibrary.requestPermissionsAsync(true);
  if (!granted) {
    return false;
  }
  const file = await download(url);
  await MediaLibrary.Asset.create(file.uri);
  return true;
}

function download(url: string): Promise<File> {
  const name = imageCacheKey(url).split('/').pop() || 'artwork';
  return File.downloadFileAsync(url, new File(Paths.cache, name), { idempotent: true });
}
