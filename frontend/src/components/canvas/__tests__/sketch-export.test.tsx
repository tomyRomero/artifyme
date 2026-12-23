import { expect, it, jest } from '@jest/globals';
import React, { createRef } from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { render, screen } from '@testing-library/react-native';
import { SketchExport, type SketchCapture } from '../SketchExport';

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async () => 'data:image/png;base64,AAAA'),
}));

// 512 pixels are 170.67 points on an iPhone, and Svg would cut that to 170
it('fills the whole image when its size is not a whole number of points', async () => {
  jest.spyOn(PixelRatio, 'get').mockReturnValue(3);
  const sketch = createRef<SketchCapture>();
  await render(<SketchExport ref={sketch} strokes={[]} />);
  await sketch.current?.capture();

  const size = { width: 512 / 3, height: 256 };
  const view = screen.toJSON() as any;
  expect(StyleSheet.flatten(view.props.style)).toMatchObject(size);
  expect(StyleSheet.flatten(view.children[0].props.style)).toMatchObject({ width: '100%', height: '100%' });
  expect(captureRef).toHaveBeenCalledWith(expect.anything(), expect.objectContaining(size));
});
