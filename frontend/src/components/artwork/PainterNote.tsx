import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppText } from '@/components/ui';
import { paint, type ColorToken } from '@/theme/colors';
import type { TypeVariant } from '@/theme/type';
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
      <PartlyMarked
        variant="detailStrong"
        color="onNoteMuted"
        plain={`The painter ${verb} your words${added ? ' ' : ''}`}
        marked={added && 'plus the style'}
      />
      <PartlyMarked variant="note" color="onNote" plain={description} marked={added} />
    </View>
  );
}

interface PartlyMarkedProps {
  variant: TypeVariant;
  color: ColorToken;
  plain: string;
  marked: string | null;
}

function PartlyMarked({ variant, color, plain, marked }: PartlyMarkedProps) {
  const { scheme } = useTheme();
  const [lineEnds, setLineEnds] = useState<number[]>([]);
  const mark = [styles.marked, scheme === 'dark' && styles.onMark];

  return (
    <AppText
      variant={variant}
      color={color}
      onTextLayout={({ nativeEvent }) => {
        const ends = endsOf(nativeEvent.lines);
        setLineEnds((current) => (String(current) === String(ends) ? current : ends));
      }}
    >
      {plain}
      {marked &&
        linesOf(marked, plain.length, lineEnds).map((line, index) => (
          <Text key={index}>
            {index > 0 && ' '}
            <Text style={mark}>{line}</Text>
          </Text>
        ))}
    </AppText>
  );
}

function endsOf(lines: { text: string }[]): number[] {
  let end = 0;
  return lines.map((line) => (end += line.text.length));
}

// iOS marks the space at the end of a line all the way to the edge, so those spaces are left out
export function linesOf(marked: string, start: number, lineEnds: number[]): string[] {
  const cuts = lineEnds.map((end) => end - start).filter((cut) => cut < marked.length && marked[cut - 1] === ' ');
  return [...cuts, marked.length + 1].map((cut, index) => marked.slice(cuts[index - 1] ?? 0, cut - 1));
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
