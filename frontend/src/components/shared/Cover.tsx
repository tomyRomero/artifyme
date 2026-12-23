import { type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { CrayonBox } from '@/components/canvas/CrayonBox';
import { Screen } from '@/components/ui';
import { useRoom } from '@/hooks/use-room';

// Over the whole app. On iOS a view of the app's own would end up below an open modal.
export function OverTheApp({ children }: { children: ReactNode }) {
  return Platform.OS === 'ios' ? (
    <FullWindowOverlay>{children}</FullWindowOverlay>
  ) : (
    <View style={StyleSheet.absoluteFill}>{children}</View>
  );
}

// What the app switcher shows, with the box where the lock screen has it
export function Cover() {
  const room = useRoom();

  return (
    <View testID="cover" style={StyleSheet.absoluteFill}>
      <Screen wall="gallery">
        <View style={[styles.box, { marginTop: 92 * room }]}>
          <CrayonBox />
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
  },
});
