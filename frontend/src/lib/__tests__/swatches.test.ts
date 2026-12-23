import { describe, expect, it } from '@jest/globals';
import { colorName, isFaintOn, trayColors } from '@/lib/swatches';

describe('swatches', () => {
  it('names a color whatever the case of its digits', () => {
    expect(colorName('#fa3741')).toBe('Tomato');
    expect(colorName('#123456')).toBe('#123456');
  });

  it('keeps eight crayons in the tray, with a color from the box among them', () => {
    expect(trayColors('#33658A')).toHaveLength(8);
    expect(trayColors('#33658A')).not.toContain('#9400D3');

    expect(trayColors('#9400D3')).toHaveLength(8);
    expect(trayColors('#9400D3')).toContain('#9400D3');
  });

  it('knows a color that would vanish on what is behind it', () => {
    expect(isFaintOn('#171A21', '#0F3A5C')).toBe(true);
    expect(isFaintOn('#171A21', '#33658A')).toBe(false);
    expect(isFaintOn('#B8304F', '#33658A')).toBe(false);
  });
});
