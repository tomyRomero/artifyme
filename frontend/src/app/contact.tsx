import { Linking, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import {
  AppText,
  type IconName,
  ListDivider,
  ListRow,
  ListSection,
  Screen,
  ScreenHeader,
  Sheet,
} from '@/components/ui';

const EMAIL = 'tomyfletcher99@hotmail.com';

const SKILLS = 'C#, ASP.NET Core, React, React Native, TypeScript, SQL Server, Azure, AWS';

const LINKS: { label: string; icon: IconName; url: string }[] = [
  { label: 'LinkedIn', icon: 'briefcase', url: 'https://www.linkedin.com/in/tomyromero/' },
  { label: 'GitHub', icon: 'code', url: 'https://github.com/tomyRomero' },
  { label: 'Portfolio site', icon: 'globe', url: 'https://tomyromero.vercel.app' },
];

export default function ContactScreen() {
  return (
    <Screen title="Contact" scroll edges={['top', 'bottom']} header={<ScreenHeader />}>
      <View style={styles.profile}>
        <Sheet tilt={-3} margin={7} style={{ paddingBottom: 25, ...styles.polaroid }}>
          <Image
            source={require('@/assets/images/headshot.jpg')}
            style={styles.photo}
            accessibilityLabel="Tomy F. Romero"
            accessibilityIgnoresInvertColors
          />
        </Sheet>
        <View style={styles.name}>
          <AppText variant="title1" accessibilityRole="header">
            Tomy F. Romero
          </AppText>
          <AppText variant="row">Full-Stack Software Engineer</AppText>
        </View>
      </View>

      <AppText style={styles.bio}>
        I build home care software at MEDsys, working across C#/.NET services, React frontends and the SQL Server behind
        scheduling, billing and authorizations. Nights and weekends I ship my own projects end to end, like this one.
      </AppText>
      <AppText variant="subhead" color="inkMuted" style={styles.place}>
        Ocala, Florida. English and Spanish.
      </AppText>
      <AppText variant="strong" accessibilityLabel={`Skills: ${SKILLS}`} style={styles.skills}>
        {SKILLS}
      </AppText>

      <ListSection>
        <ListRow icon="mail" label="Email me" onPress={() => Linking.openURL(`mailto:${EMAIL}`)} />
        {LINKS.map((link) => (
          <View key={link.label}>
            <ListDivider />
            <ListRow icon={link.icon} label={link.label} onPress={() => WebBrowser.openBrowserAsync(link.url)} />
          </View>
        ))}
      </ListSection>

      <AppText variant="subhead" color="inkMuted" style={styles.invitation}>
        Want to talk shop about .NET, React or SQL, or ask about one of my projects? Email is the fastest way to reach
        me.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginTop: 12,
  },
  polaroid: {
    width: 118,
    height: 136,
    marginLeft: 6,
  },
  photo: {
    flex: 1,
  },
  name: {
    flex: 1,
    gap: 4,
  },
  bio: {
    marginTop: 22,
  },
  place: {
    marginTop: 10,
  },
  skills: {
    marginTop: 14,
    marginBottom: 20,
  },
  invitation: {
    marginTop: 16,
    paddingHorizontal: 18,
  },
});
