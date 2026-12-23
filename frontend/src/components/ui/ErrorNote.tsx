import { StyleSheet, View } from 'react-native';
import { paint } from '@/theme/colors';
import { AppText } from './AppText';

// What went wrong, said on the wall next to where it did
export function ErrorNote({ message }: { message: string }) {
  return (
    <View style={styles.message} accessible accessibilityRole="alert" accessibilityLabel={message}>
      <View style={styles.badge}>
        <AppText variant="detailStrong" maxFontSizeMultiplier={1} style={styles.mark}>
          !
        </AppText>
      </View>
      <AppText variant="label" style={styles.text}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  message: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 2,
  },
  badge: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: paint.red,
  },
  mark: {
    color: paint.paper,
  },
  text: {
    flexShrink: 1,
  },
});
