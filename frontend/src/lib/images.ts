import { File, Paths } from 'expo-file-system';
import type * as ExpoMediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';

// The library has no web version, and throws there as soon as it's imported
function loadMediaLibrary(): typeof ExpoMediaLibrary {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, not at startup
  return require('expo-media-library');
}

// The signature changes on every response. The image at a path never does.
export function imageCacheKey(url: string): string {
  return url.split('?')[0];
}

// A signed link would expire within the hour
export async function shareImage(url: string): Promise<void> {
  const file = await download(url);
  await Sharing.shareAsync(file.uri);
}

export async function saveImageToPhotos(url: string): Promise<boolean> {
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
