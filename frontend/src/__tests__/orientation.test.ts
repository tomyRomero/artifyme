import { expect, it } from '@jest/globals';
import { IOSConfig } from 'expo/config-plugins';
import app from '../../app.json';

it('keeps a phone upright and lets an iPad turn', () => {
  const { orientation, ios } = app.expo as { orientation: 'portrait'; ios: { supportsTablet: boolean } };
  const plist = IOSConfig.RequiresFullScreen.setRequiresFullScreen(
    { ios },
    IOSConfig.Orientation.setOrientation({ orientation }, {}),
  );

  expect(plist.UISupportedInterfaceOrientations).toEqual([
    'UIInterfaceOrientationPortrait',
    'UIInterfaceOrientationPortraitUpsideDown',
  ]);
  expect(plist['UISupportedInterfaceOrientations~ipad']).toEqual(
    expect.arrayContaining(['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight']),
  );
  expect(ios.supportsTablet).toBe(true);
});
