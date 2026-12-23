import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { updateArtwork } from '@/api/artworks';
import { PainterNote } from '@/components/artwork/PainterNote';
import { Sketch } from '@/components/canvas/Sketch';
import { SketchExport, type SketchCapture } from '@/components/canvas/SketchExport';
import { AppText, Banner, Button, Chip, Screen, ScreenHeader, Sheet, SideBySide, TextField } from '@/components/ui';
import { artworkKeys } from '@/hooks/use-artworks';
import { useFieldErrors } from '@/hooks/use-form';
import { useBeside, useUprightTablet } from '@/hooks/use-room';
import { useStyles } from '@/hooks/use-styles';
import { errorMessage } from '@/lib/alerts';
import { type Words } from '@/lib/drawing';
import { useSession } from '@/lib/session';
import { useCloseStudio, useStudio } from '@/lib/studio';
import { suggestTitle, TITLE_MAX_LENGTH } from '@/lib/title';
import { artworkWords } from '@/lib/validation';
import { radii } from '@/theme/tokens';

const SKETCH_WIDTH = 92;
const SMALL_PHONE = { width: 360, height: 640 };

export default function DescribeScreen() {
  const studio = useStudio();
  const { drawing, words, artwork } = studio;
  const close = useCloseStudio();
  const queryClient = useQueryClient();
  const signedIn = useSession().status === 'signedIn';

  const fields = useFieldErrors<Words>(artworkWords);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const sketch = useRef<SketchCapture>(null);

  const styleOptions = useStyles().data ?? [];
  const style = styleOptions.find((candidate) => candidate.id === words.style) ?? null;

  const beside = useBeside();
  const { width, height } = useWindowDimensions();
  const besideWidth = Math.min(width * 0.36, (height - 220) / 1.5);
  const upright = useUprightTablet();
  const aboveWidth = upright ? Math.min(240, width * 0.24) : width < SMALL_PHONE.width ? 72 : SKETCH_WIDTH;

  const editing = artwork !== null;
  const styleChanged = editing && words.style !== artwork.style;
  const wordsOnly = editing && !drawing.changed && !styleChanged;
  // The title follows the description until it's changed by hand
  const titleIsSuggested = words.title === '' || words.title === suggestTitle(words.description);

  const change = (next: Words) => {
    studio.setWords(next);
    fields.recheck(next);
  };
  const changeDescription = (description: string) =>
    change({ ...words, description, title: titleIsSuggested ? suggestTitle(description) : words.title });
  const changeTitle = (title: string) => change({ ...words, title });
  const changeStyle = (id: string | null) => studio.setWords({ ...words, style: id });

  const submit = async () => {
    if (submitting.current || !fields.validate(words)) {
      return;
    }
    if (!signedIn) {
      router.push('/login');
      return;
    }

    if (!wordsOnly && studio.painting) {
      // Paintings are made one at a time
      router.navigate(studio.address('generation'));
      return;
    }

    setFailure(null);
    submitting.current = true;
    if (wordsOnly) {
      setSaving(true);
      try {
        await updateArtwork(artwork.id, { title: words.title.trim(), description: words.description.trim() });
        await queryClient.invalidateQueries({ queryKey: artworkKeys.all });
        close();
      } catch (error) {
        setFailure(errorMessage(error));
      } finally {
        setSaving(false);
        submitting.current = false;
      }
      return;
    }

    try {
      studio.generate(await sketch.current!.capture());
      router.push(studio.address('generation'));
    } catch {
      setFailure('Couldn’t read your sketch. Try again.');
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Screen
      title="Describe"
      wall="describe"
      scroll
      wide
      header={<ScreenHeader leaveLabel="Back to the sketch" />}
      footerInContent={upright || height < SMALL_PHONE.height}
      footer={
        <View style={styles.submit}>
          {editing && !wordsOnly && (
            <AppText variant="subhead" style={styles.reason}>
              {drawing.changed ? 'The sketch has changed' : 'The style has changed'}, so it gets a new painting.
            </AppText>
          )}
          <Button size="lg" label={submitLabel(signedIn, wordsOnly)} onPress={submit} loading={saving} />
        </View>
      }
    >
      <SideBySide picture={beside && <SketchSheet width={besideWidth} />}>
        <View style={styles.content}>
          <AppText variant="display" accessibilityRole="header">
            What did you draw?
          </AppText>
          <View style={styles.words}>
            {!beside && <SketchSheet width={aboveWidth} style={styles.sketch} />}
            <TextField
              label="What did you draw?"
              hideLabel
              placeholder="A cat asleep on a red sofa"
              value={words.description}
              onChangeText={changeDescription}
              onBlur={() => fields.check('description', words)}
              error={fields.errors.description}
              multiline
              autoFocus={!editing && words.description === ''}
              maxLength={500}
              style={styles.description}
              boxStyle={[styles.area, !beside && { minHeight: aboveWidth * 1.5 + 4 }]}
            />
          </View>

          {failure && <Banner tone="error" message={failure} />}

          <TextField
            label="Title"
            value={words.title}
            onChangeText={changeTitle}
            onBlur={() => fields.check('title', words)}
            error={fields.errors.title}
            maxLength={TITLE_MAX_LENGTH}
            returnKeyType="done"
            onSubmitEditing={submit}
          />

          {styleOptions.length > 0 && (
            <View style={styles.styles}>
              <AppText variant="label" accessibilityRole="header">
                Style
              </AppText>
              <View style={styles.chips}>
                <Chip label="None" selected={words.style === null} onPress={() => changeStyle(null)} />
                {styleOptions.map((option) => (
                  <Chip
                    key={option.id}
                    label={option.name}
                    selected={option.id === words.style}
                    onPress={() => changeStyle(option.id)}
                  />
                ))}
              </View>
            </View>
          )}

          {words.description.trim() !== '' && (
            <PainterNote verb="reads" description={words.description.trim()} added={style && `, ${style.words}`} />
          )}
        </View>
      </SideBySide>

      <SketchExport ref={sketch} strokes={drawing.paths} />
    </Screen>
  );
}

function SketchSheet({ width, style }: { width: number; style?: StyleProp<ViewStyle> }) {
  const { drawing } = useStudio();
  const height = width * 1.5;

  return (
    <Sheet
      tilt={-3}
      style={[{ width, height }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Sketch strokes={drawing.paths} width={width} height={height} />
    </Sheet>
  );
}

function submitLabel(signedIn: boolean, wordsOnly: boolean): string {
  if (!signedIn) {
    return 'Sign in to color it in';
  }
  return wordsOnly ? 'Save changes' : 'Color it in';
}

const styles = StyleSheet.create({
  content: {
    gap: 18,
    paddingTop: 8,
    paddingBottom: 12,
  },
  submit: {
    gap: 8,
  },
  reason: {
    textAlign: 'center',
  },
  words: {
    flexDirection: 'row',
    gap: 18,
    marginTop: -2,
  },
  sketch: {
    marginTop: 3,
    marginLeft: 4,
  },
  description: {
    flex: 1,
  },
  area: {
    flexGrow: 1,
    minHeight: 142,
    borderRadius: radii.field,
  },
  styles: {
    gap: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
