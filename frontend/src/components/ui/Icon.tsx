import { StyleSheet, type ColorValue } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { icons, type IconName } from './icons';

export type { IconName };

interface IconProps {
  name: IconName;
  color: ColorValue;
  size?: number;
}

export function Icon({ name, color, size = 24 }: IconProps) {
  const [lines, solid] = icons[name];

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={styles.icon}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {lines !== '' && (
        <Path d={lines} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      )}
      {solid !== '' && <Path d={solid} fill={color} />}
    </Svg>
  );
}

const styles = StyleSheet.create({
  // Next to long words too
  icon: {
    flexShrink: 0,
  },
});
