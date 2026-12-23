import { Platform } from 'react-native';

// A phone calls the chosen button selected, a browser calls it pressed
export function selectedState(selected: boolean | undefined) {
  return Platform.OS === 'web' ? { 'aria-pressed': selected } : { 'aria-selected': selected };
}
