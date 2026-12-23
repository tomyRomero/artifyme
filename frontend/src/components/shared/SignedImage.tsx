import React from 'react';
import { Image, type ImageProps } from 'expo-image';
import { imageCacheKey } from '@/lib/image-cache-key';

interface SignedImageProps extends Omit<ImageProps, 'source'> {
  url: string | null;
}

// Cached by image, not by the signed URL. Without one, the paper stays blank.
export default function SignedImage({ url, ...props }: SignedImageProps) {
  const source = url ? { uri: url, cacheKey: imageCacheKey(url) } : null;
  return <Image source={source} transition={150} {...props} />;
}
