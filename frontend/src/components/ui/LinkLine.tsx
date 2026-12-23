import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Button } from './Button';

interface LinkLineProps {
  words: string;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}

// A question, and the link that answers it
export function LinkLine({ words, ...link }: LinkLineProps) {
  return (
    <View style={styles.line}>
      <AppText variant="strong">{words}</AppText>
      <Button variant="link" {...link} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
