import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { SamplePicture } from '@/components/artwork/SamplePicture';
import { AppText, Button, Screen, ScreenHeader, SideBySide } from '@/components/ui';
import { useRoomBeside } from '@/hooks/use-room';
import { paint, palettes } from '@/theme/colors';

const STEPS = [
  { title: 'Draw anything', body: 'A few simple lines are enough.', wall: palettes.draw.light.wall, ink: paint.paper },
  { title: 'Say what it is', body: 'Add a style if you like.', wall: palettes.describe.light.wall, ink: paint.onPaper },
  {
    title: 'Watch it get colored in',
    body: 'It follows your lines, step by step.',
    wall: palettes.painting.light.wall,
    ink: paint.onPaper,
  },
];

export default function AboutScreen() {
  return (
    <Screen
      title="About"
      scroll
      wide
      header={<ScreenHeader />}
      footer={
        <>
          <Button size="lg" label="Start drawing" onPress={() => router.push('/studio')} />
          <Button
            variant="link"
            label="Made by Tomy F. Romero"
            onPress={() => router.push('/contact')}
            style={styles.maker}
          />
        </>
      }
    >
      <SideBySide
        before={
          <>
            <AppText variant="display" accessibilityRole="header" style={styles.title}>
              ArtifyMe
            </AppText>
            <AppText color="inkMuted" style={styles.intro}>
              Turns your drawings into paintings.
            </AppText>
          </>
        }
        picture={<BeforeAndAfter />}
      >
        <View style={styles.steps}>
          {STEPS.map((step, index) => (
            <View key={step.title} style={styles.step} accessible>
              <View style={[styles.number, { backgroundColor: step.wall }]}>
                <AppText variant="title2" maxFontSizeMultiplier={1.2} style={{ color: step.ink }}>
                  {index + 1}
                </AppText>
              </View>
              <View style={styles.words}>
                <AppText variant="buttonSmall">{step.title}</AppText>
                <AppText color="inkMuted">{step.body}</AppText>
              </View>
            </View>
          ))}
        </View>

        <AppText variant="subhead" color="inkMuted" style={styles.how}>
          The painting is done by Stable Diffusion with ControlNet, which follows the lines of your sketch.
        </AppText>
      </SideBySide>
    </Screen>
  );
}

function BeforeAndAfter() {
  const room = useRoomBeside();
  const at = (left: number, top: number) => ({ position: 'absolute' as const, left: left * room, top: top * room });

  return (
    <View
      style={[styles.pictures, { width: 362 * room, height: 238 * room }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="A sketch of sunflowers in a vase, and the painting made from it"
    >
      <SamplePicture tilt={-4} width={150 * room} style={at(34, 6)} />
      <SamplePicture painting="sunflowers" tilt={3} width={150 * room} style={at(176, 10)} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    marginTop: 8,
  },
  intro: {
    marginTop: 6,
  },
  pictures: {
    alignSelf: 'center',
    marginTop: 6,
  },
  steps: {
    gap: 16,
    marginTop: 24,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  number: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  words: {
    flex: 1,
  },
  how: {
    marginTop: 22,
  },
  maker: {
    alignSelf: 'center',
    marginTop: 6,
  },
});
