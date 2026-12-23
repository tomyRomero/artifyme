import { StyleSheet, View } from 'react-native';
import { G, Path, Svg } from 'react-native-svg';
import { AppText, Icon } from '@/components/ui';
import { useRoom } from '@/hooks/use-room';
import { paint } from '@/theme/colors';
import { CrayonShapes } from './Crayon';

const CRAYONS = [
  { color: '#E23A26', top: 22 },
  { color: '#F26419', top: 4 },
  { color: '#0B7A43', top: 30 },
  { color: '#B8304F', top: 12 },
  { color: '#6874E7', top: 24 },
];
const LID = '#3E769D';

// Open with crayons in it, or closed with a lock on it
export function CrayonBox({ open = false }: { open?: boolean }) {
  const scale = useRoom();
  const wordTop = open ? 160 : 170;

  return (
    <View
      style={{ width: 240 * scale, height: 290 * scale }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 240 290">
        {open &&
          CRAYONS.map(({ color, top }, index) => (
            <G key={color} transform={`translate(${17 + index * 41} ${top})`}>
              <CrayonShapes color={color} height={150} />
            </G>
          ))}
        <Path d={open ? 'M8 96Q120 142 232 96V282H8z' : 'M8 96H232V282H8z'} fill={paint.crayon} />
        <Path d={`M206 ${open ? 104 : 96}L232 96V282H206z`} fill="#000000" fillOpacity={0.14} />
        <Path d="M8 262h224v20H8z" fill="#000000" fillOpacity={0.14} />
        <Path
          d={`M40 ${wordTop + 56}q18-9 36 0t36 0 36 0 36 0`}
          fill="none"
          stroke={paint.paper}
          strokeWidth={7}
          strokeLinecap="round"
        />
        {!open && (
          <>
            <Path d="M2 40q0-6 6-6h224q6 0 6 6v72H2z" fill={LID} />
            <Path d="M206 34h26q6 0 6 6v72h-32z" fill="#000000" fillOpacity={0.14} />
            <Path d="M2 105h236v7H2z" fill="#000000" fillOpacity={0.24} />
          </>
        )}
      </Svg>
      <AppText
        variant="display"
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.name,
          { top: wordTop * scale, width: 224 * scale, fontSize: 42 * scale, lineHeight: 50 * scale },
        ]}
      >
        ArtifyMe
      </AppText>
      {!open && (
        <View
          style={[
            styles.lock,
            { left: 83 * scale, top: 81 * scale, width: 58 * scale, height: 58 * scale, borderRadius: 29 * scale },
          ]}
        >
          <Icon name="lock" size={36 * scale} color={paint.paper} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  name: {
    position: 'absolute',
    left: 0,
    textAlign: 'center',
    color: paint.yellow,
  },
  lock: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: paint.crayonRed,
  },
});
