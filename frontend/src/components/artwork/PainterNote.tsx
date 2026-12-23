import { StyleSheet, Text, View } from 'react-native';
import { AppText } from '@/components/ui';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';

interface PainterNoteProps {
  verb: 'reads' | 'read';
  description: string;
  // What the style adds to the description
  added: string | null;
}

// What the painter is told, with the style's part marked
export function PainterNote({ verb, description, added }: PainterNoteProps) {
  const { scheme, colors } = useTheme();

  return (
    <View
      accessible
      style={[
        styles.note,
        { backgroundColor: colors.note },
        // On a dark wall the note is a shade of it, with nothing to cast a shadow
        scheme === 'light' && { boxShadow: `0 4px 0 ${colors.shadow}` },
      ]}
    >
      <AppText variant="detailStrong" color="onNoteMuted">
        The painter {verb} your words{added && ' '}
        {added && <Marked>plus the style</Marked>}
      </AppText>
      <AppText variant="note" color="onNote">
        {description}
        {added && <Marked>{added}</Marked>}
      </AppText>
    </View>
  );
}

function Marked({ children }: { children: string }) {
  const { scheme } = useTheme();
  return <Text style={[styles.marked, scheme === 'dark' && styles.onMark]}>{children}</Text>;
}

const styles = StyleSheet.create({
  note: {
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  marked: {
    backgroundColor: paint.highlighter,
  },
  onMark: {
    color: paint.onPaper,
  },
});
