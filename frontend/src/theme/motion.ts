import { Easing } from 'react-native';

export const durations = {
  fast: 150,
  base: 250,
  slow: 400,
} as const;

export const easeOut = Easing.bezier(0.2, 0, 0, 1);

// Off in tests, where fake timers drive the animations
export const nativeDriver = true;
