import { useId } from 'react';
import { ClipPath, Defs, G, Path, Svg } from 'react-native-svg';
import { paint } from '@/theme/colors';
import { CrayonShapes } from './Crayon';

const LENGTH = 190;
const FRONT_HALF = 'M-6-6H48V96l-9 8-9-9-9 9-9-9-9 8-9-8z';
const BACK_HALF = 'M-6 104l9 8 9-9 9 9 9-9 9 9 9-8V200H-6z';

export function SnappedCrayon({ width }: { width: number }) {
  const id = useId();

  return (
    <Svg width={width} height={(width * 120) / 230} viewBox="0 0 230 120">
      <Defs>
        <ClipPath id={`${id}-front`}>
          <Path d={FRONT_HALF} />
        </ClipPath>
        <ClipPath id={`${id}-back`}>
          <Path d={BACK_HALF} />
        </ClipPath>
      </Defs>
      <G transform="translate(112 34) rotate(-82) translate(-21 -100)">
        <G clipPath={`url(#${id}-front)`}>
          <CrayonShapes color={paint.crayon} height={LENGTH} />
        </G>
      </G>
      <G transform="translate(122 62) rotate(-62) translate(-21 -100)">
        <G clipPath={`url(#${id}-back)`}>
          <CrayonShapes color={paint.crayon} height={LENGTH} />
        </G>
      </G>
    </Svg>
  );
}
