import { Image } from 'expo-image';
import { type StyleProp, type ViewStyle } from 'react-native';
import { Sketch } from '@/components/canvas/Sketch';
import { Sheet } from '@/components/ui';
import { SUNFLOWERS } from '@/lib/samples';

const PAINTINGS = {
  sunflowers: require('@/assets/samples/sunflowers.jpg'),
  lake: require('@/assets/samples/lake.jpg'),
  rocket: require('@/assets/samples/rocket.jpg'),
};

interface SamplePictureProps {
  // Without a painting, the sketch of the sunflowers
  painting?: keyof typeof PAINTINGS;
  tilt: number;
  width: number;
  style?: StyleProp<ViewStyle>;
}

const MARGIN = 6;

export function SamplePicture({ painting, tilt, width, style }: SamplePictureProps) {
  const height = width * 1.5;

  return (
    <Sheet tilt={tilt} margin={painting ? MARGIN : 0} style={[{ width, height }, style]}>
      {painting ? (
        <Image source={PAINTINGS[painting]} style={{ flex: 1 }} contentFit="cover" />
      ) : (
        <Sketch strokes={SUNFLOWERS} width={width} height={height} />
      )}
    </Sheet>
  );
}
