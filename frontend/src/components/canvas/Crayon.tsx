import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';

export const CRAYON_WIDTH = 42;

interface CrayonProps {
  color: string;
  height: number;
  // A white line around it
  selected?: boolean;
  // A thin line, for a color close to what is behind it
  edged?: boolean;
  scale?: number;
}

const TIP = 'M16.5 3.5Q21 0 25.5 3.5L33 36H9z';
const TIP_SHADE = 'M16.5 3.5Q21 0 25.5 3.5L33 36h-6z';
const WRAPPER_WAVE = 'M4 66q8.5-7 17 0t17 0v9q-8.5 7-17 0t-17 0z';

// Room for the line around it, which would be cut at the edge of the drawing
const BLEED = 5;

// For a drawing with a crayon in it
export function CrayonShapes({ color, height }: { color: string; height: number }) {
  return (
    <>
      <Path d={TIP} fill={color} />
      <Path d={TIP_SHADE} fill="#000000" fillOpacity={0.12} />
      <Path d={`M4 36h34v${height - 36}H4z`} fill={color} />
      <Path d={`M4 54h34v${height - 54}H4z`} fill="#FFFFFF" fillOpacity={0.2} />
      <Path d={WRAPPER_WAVE} fill={paint.onPaper} />
      <Path d={`M29 36h9v${height - 36}h-9z`} fill="#000000" fillOpacity={0.13} />
    </>
  );
}

export const Crayon = memo(function Crayon({ color, height, selected, edged, scale = 1 }: CrayonProps) {
  const { colors } = useTheme();
  const outline = `M16.5 3.5Q21 0 25.5 3.5L33 36H38V${height}H4V36H9z`;
  const size = { width: CRAYON_WIDTH + BLEED * 2, height: height + BLEED * 2 };

  return (
    <View style={{ width: CRAYON_WIDTH * scale, height: height * scale }} pointerEvents="none">
      <Svg
        width={size.width * scale}
        height={size.height * scale}
        viewBox={`${-BLEED} ${-BLEED} ${size.width} ${size.height}`}
        style={[styles.drawing, { left: -BLEED * scale, top: -BLEED * scale }]}
      >
        {selected && (
          <Path d={outline} fill={paint.paper} stroke={paint.paper} strokeWidth={9} strokeLinejoin="round" />
        )}
        <CrayonShapes color={color} height={height} />
        {edged && !selected && (
          <Path d={outline} fill="none" stroke={colors.crayonEdge} strokeWidth={2} strokeLinejoin="round" />
        )}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  drawing: {
    position: 'absolute',
  },
});
