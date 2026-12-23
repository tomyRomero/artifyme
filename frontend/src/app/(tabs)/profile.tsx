import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import type { UserProfile } from '@/api/types';
import {
  AppText,
  Button,
  Icon,
  LinkLine,
  ListDivider,
  ListRow,
  LargeTitleScreen,
  ListSection,
  SegmentedControl,
  Skeleton,
  SwitchRow,
} from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useLargeText } from '@/hooks/use-room';
import { useSignOut } from '@/hooks/use-sign-out';
import { promptBiometrics, useBiometrics } from '@/lib/biometrics';
import { appVersion, hasHaptics, inExpoGo, onWeb } from '@/lib/device';
import { useNotificationSupport, useTurnOffNotifications, useTurnOnNotifications } from '@/lib/notifications';
import { usePreferences, type Appearance } from '@/lib/preferences';
import { useSession } from '@/lib/session';
import { paint } from '@/theme/colors';
import { useTheme } from '@/theme/use-theme';

const APPEARANCES: readonly { value: Appearance; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

// The owner on the left, the settings on the right
const ROOM_FOR_HALVES = 760;

export default function ProfileScreen() {
  const signedIn = useSession().status === 'signedIn';
  const preferences = usePreferences();
  const { colors } = useTheme();
  const halves = useWindowDimensions().width >= ROOM_FOR_HALVES;

  return (
    <LargeTitleScreen title="Me" wide={halves}>
      <View style={halves && styles.halves}>
        <View style={halves && styles.owner}>
          <View style={halves && styles.ownerWords}>{signedIn ? <Identity /> : <SignInCard />}</View>
        </View>

        <View style={[styles.groups, halves && styles.groupsBeside]}>
          <ListSection>
            <View style={styles.appearance}>
              <Icon name="appearance" color={colors.onCard} />
              <SegmentedControl
                accessibilityLabel="Appearance"
                options={APPEARANCES}
                value={preferences.appearance}
                onChange={preferences.setAppearance}
              />
            </View>
            {hasHaptics() && (
              <>
                <ListDivider />
                <SwitchRow
                  icon="vibrate"
                  label="Haptics"
                  value={preferences.haptics}
                  onValueChange={preferences.setHaptics}
                />
              </>
            )}
          </ListSection>

          {signedIn && !onWeb() && (
            <ListSection>
              <BiometricRows />
              <ListDivider />
              <NotificationsRow />
            </ListSection>
          )}

          {signedIn && (
            <ListSection>
              <ListRow icon="phone" label="Devices" onPress={() => router.push('/devices')} />
              <ListDivider />
              <ListRow icon="key" label="Change password" onPress={() => router.push('/password')} />
              <ListDivider />
              <ListRow icon="bin" label="Delete account" destructive onPress={() => router.push('/delete-account')} />
            </ListSection>
          )}

          <ListSection>
            <ListRow icon="info" label="About ArtifyMe" value={appVersion()} onPress={() => router.push('/about')} />
            <ListDivider />
            <ListRow icon="code" label="Contact the developer" onPress={() => router.push('/contact')} />
          </ListSection>
        </View>
      </View>
    </LargeTitleScreen>
  );
}

function BiometricRows() {
  const preferences = usePreferences();
  const biometrics = useBiometrics();
  const available = biometrics.data?.available ?? false;
  const name = biometrics.data?.name ?? 'Face ID';

  // Asking once first proves it works, so it can't shut its owner out
  const turnOn = (set: (on: boolean) => void) => async (on: boolean) => {
    if (!on) {
      set(false);
    } else if (await promptBiometrics(`Use ${name} with ArtifyMe`)) {
      set(true);
    }
  };

  const missing = inExpoGo() ? 'Works in the installed app, not in Expo Go' : `Set up ${name} in Settings first`;

  return (
    <>
      <SwitchRow
        icon="face"
        label={`Sign in with ${name}`}
        detail={biometrics.data && !available ? missing : undefined}
        value={preferences.biometricSignIn && available}
        onValueChange={turnOn(preferences.setBiometricSignIn)}
        disabled={!available}
      />
      <ListDivider />
      <SwitchRow
        icon="lock"
        label={`Lock with ${name}`}
        detail="Asks when you open the app"
        value={preferences.appLock}
        onValueChange={turnOn(preferences.setAppLock)}
        disabled={!available && !preferences.appLock}
      />
    </>
  );
}

function NotificationsRow() {
  const preferences = usePreferences();
  const support = useNotificationSupport().data;
  const turnOn = useTurnOnNotifications();
  const turnOff = useTurnOffNotifications();

  return (
    <SwitchRow
      icon="bell"
      label="Notifications"
      detail={notificationsDetail(support)}
      value={preferences.artworkNotifications && support?.available === true && support.allowed}
      onValueChange={(on) => (on ? turnOn() : turnOff())}
      disabled={support?.available !== true}
    />
  );
}

function notificationsDetail(support: ReturnType<typeof useNotificationSupport>['data']): string {
  if (support?.available === false) {
    return support.reason === 'expo-go'
      ? 'Work in the installed app, not in Expo Go'
      : 'This build isn’t set up for them';
  }
  return support && !support.allowed && !support.canAsk ? 'Off for ArtifyMe in Settings' : 'When a painting is ready';
}

function Identity() {
  const signOut = useSignOut();
  const { data: profile, isError, refetch } = useProfile();
  const preferences = usePreferences();
  const biometrics = useBiometrics();
  // Large words need the whole width, with the button below them
  const row = useLargeText() && styles.wholeRow;

  // Kept behind Face ID only when Face ID can open it again
  const keepFor =
    preferences.biometricSignIn && biometrics.data?.available && profile ? { email: profile.email } : undefined;

  return (
    <View style={styles.identity}>
      {profile ? (
        <Who profile={profile} style={row} />
      ) : isError ? (
        <View style={[styles.words, row]}>
          <AppText>Your name and email couldn’t be loaded.</AppText>
          <Button variant="link" label="Try again" onPress={() => refetch()} style={styles.retry} />
        </View>
      ) : (
        <View accessible accessibilityLabel="Loading your name" style={[styles.who, row]}>
          <Skeleton style={styles.avatar} />
          <View style={[styles.words, styles.waiting]}>
            <Skeleton style={{ height: 20, width: '70%' }} />
            <Skeleton style={{ height: 16, width: '90%' }} />
          </View>
        </View>
      )}
      <Button variant="secondary" label="Sign out" onPress={() => signOut(keepFor)} style={styles.signOut} />
    </View>
  );
}

function Who({ profile, style }: { profile: UserProfile; style: StyleProp<ViewStyle> }) {
  const name = `${profile.firstName} ${profile.lastName}`;
  const initials = `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase();

  return (
    <View accessible accessibilityLabel={`Signed in as ${name}, ${profile.email}`} style={[styles.who, style]}>
      <View style={[styles.avatar, styles.initials]}>
        <AppText variant="title2" maxFontSizeMultiplier={1.2} style={styles.onRed}>
          {initials}
        </AppText>
      </View>
      <View style={styles.words}>
        <AppText variant="title2">{name}</AppText>
        <AppText color="inkMuted" maxFontSizeMultiplier={2}>
          {profile.email}
        </AppText>
      </View>
    </View>
  );
}

function SignInCard() {
  return (
    <View style={styles.guest}>
      <AppText color="inkMuted">Sign in to keep your drawings. They are ready on any device.</AppText>
      <Button size="lg" label="Sign in" onPress={() => router.push('/login')} style={styles.signIn} />
      <LinkLine words="New here?" label="Create an account" onPress={() => router.push('/signup')} />
    </View>
  );
}

const styles = StyleSheet.create({
  halves: {
    flexDirection: 'row',
  },
  owner: {
    width: '50%',
    paddingRight: 40,
  },
  ownerWords: {
    maxWidth: 360,
  },
  groups: {
    gap: 14,
  },
  groupsBeside: {
    width: '50%',
    maxWidth: 600,
    marginTop: 14,
  },
  appearance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 6,
  },
  identity: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    marginTop: 14,
    marginBottom: 16,
  },
  who: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  wholeRow: {
    flexBasis: '100%',
    flexShrink: 0,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  initials: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: paint.crayonRed,
  },
  onRed: {
    color: paint.paper,
  },
  words: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 140,
  },
  waiting: {
    gap: 8,
  },
  retry: {
    alignSelf: 'flex-start',
    marginLeft: -8,
  },
  signOut: {
    paddingHorizontal: 18,
  },
  guest: {
    gap: 4,
    marginTop: 8,
    marginBottom: 12,
  },
  signIn: {
    marginTop: 16,
  },
});
