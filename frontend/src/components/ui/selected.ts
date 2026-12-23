import { onWeb } from '@/lib/device';

// A phone calls the chosen button selected, a browser calls it pressed
export function selectedState(selected: boolean | undefined) {
  return onWeb() ? { 'aria-pressed': selected } : { 'aria-selected': selected };
}
