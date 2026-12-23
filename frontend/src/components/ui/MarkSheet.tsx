import { Path, Svg } from 'react-native-svg';
import { useRoom } from '@/hooks/use-room';
import { paint } from '@/theme/colors';
import { Sheet } from './Sheet';

const MARKS = {
  tick: [{ d: 'M14 70c11 8 21 20 29 34C54 76 74 47 99 26', color: paint.green }],
  noConnection: [
    {
      d: 'M31 94h50c16 0 25-10 23-23-2-11-11-17-21-16C79 38 66 28 52 30 38 32 29 42 29 55 16 55 7 64 8 76c1 11 10 18 23 18z',
      color: paint.crayon,
    },
    { d: 'M20 20l74 92', color: paint.crayonRed },
  ],
  question: [{ d: 'M22 38C20 14 42 8 58 9c20 1 33 15 31 33-2 20-32 23-33 45M56 117v1', color: paint.crayon }],
} as const;

export type MarkName = keyof typeof MARKS;

// Drawn with a thick crayon
export function Mark({ name, size }: { name: MarkName; size: number }) {
  return (
    <Svg width={size} height={(size * 130) / 112} viewBox="0 0 112 130">
      {MARKS[name].map(({ d, color }) => (
        <Path key={d} d={d} stroke={color} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </Svg>
  );
}

interface MarkSheetProps {
  mark: MarkName;
  tilt: number;
  width?: number;
}

export function MarkSheet({ mark, tilt, width = 170 }: MarkSheetProps) {
  const shown = width * useRoom();

  return (
    <Sheet
      tilt={tilt}
      style={{ width: shown, height: shown * 1.5, alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Mark name={mark} size={shown * 0.65} />
    </Sheet>
  );
}
