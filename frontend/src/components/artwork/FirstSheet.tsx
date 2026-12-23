import { StyleSheet, View } from 'react-native';
import { Crayon } from '@/components/canvas/Crayon';
import { AppText, Button, Sheet } from '@/components/ui';
import { useRoom } from '@/hooks/use-room';
import { paint } from '@/theme/colors';
import { columnWidth } from '@/theme/tokens';

const WIDTH = 278;
// The words are on the sheet, so only the button and the tab bar need their own
const BUTTON_AND_TABS = 140;

export function FirstSheet({ onStart }: { onStart: () => void }) {
  const scale = useRoom(BUTTON_AND_TABS);
  const fontSize = Math.max(18, 24 * scale);

  return (
    <View style={styles.container}>
      <View style={{ width: WIDTH * scale }}>
        <Sheet tilt={-2.5} style={[styles.sheet, { height: WIDTH * 1.5 * scale, paddingBottom: 60 * scale }]}>
          <AppText
            variant="title2"
            accessibilityRole="header"
            style={[styles.words, { fontSize, lineHeight: fontSize * 1.25 }]}
          >
            Your first drawing goes here
          </AppText>
        </Sheet>
        <View style={[styles.crayon, { left: 120 * scale, top: 262 * scale }]}>
          <Crayon color={paint.crayon} height={190} scale={scale} />
        </View>
      </View>
      <Button size="lg" label="Start drawing" onPress={onStart} style={[styles.start, { marginTop: 85 * scale }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: columnWidth,
    marginTop: 20,
    alignItems: 'center',
  },
  sheet: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: {
    maxWidth: '79%',
    textAlign: 'center',
    color: paint.onPaper,
  },
  start: {
    alignSelf: 'stretch',
  },
  crayon: {
    position: 'absolute',
    transform: [{ rotate: '38deg' }],
  },
});
