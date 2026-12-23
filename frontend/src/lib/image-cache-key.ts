// The signature changes on every response. The image at a path never does.
export function imageCacheKey(url: string): string {
  return url.split('?')[0];
}
