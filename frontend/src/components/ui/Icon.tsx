import { type ComponentProps } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// Hidden from screen readers, which would read the glyph out as a symbol
export function Icon(props: ComponentProps<typeof Ionicons>) {
  return <Ionicons accessibilityElementsHidden importantForAccessibility="no-hide-descendants" {...props} />;
}
