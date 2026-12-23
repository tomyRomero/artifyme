import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import type { DeviceSession } from '@/api/types';
import { LoadError } from '@/components/shared/LoadError';
import { AppText, Button, ListDivider, ListRow, ListSection, Screen, ScreenHeader, Skeleton } from '@/components/ui';
import { useDevices, useSignOutDevice } from '@/hooks/use-devices';
import { alertError, showAlert } from '@/lib/alerts';
import { WEB_BROWSER } from '@/lib/device';
import { timeAgoInSentence } from '@/lib/time';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

export default function DevicesScreen() {
  const { colors } = useTheme('me');
  const devices = useDevices();
  const signOut = useSignOutDevice();

  const confirmSignOut = (device: DeviceSession) =>
    showAlert(`Sign out ${deviceName(device)}?`, 'It will need to sign in again to see your drawings.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () =>
          signOut.mutate(device.id, { onError: (error) => alertError('Couldn’t sign that device out', error) }),
      },
    ]);

  return (
    <Screen title="Devices" scroll edges={['top', 'bottom']} header={<ScreenHeader />}>
      <AppText variant="display" accessibilityRole="header" style={styles.title}>
        Devices
      </AppText>
      <AppText color="inkMuted" style={styles.intro}>
        Signed in to your account. Sign out any you no longer use.
      </AppText>

      {devices.data ? (
        <ListSection>
          {devices.data.map((device, index) => (
            <Fragment key={device.id}>
              {index > 0 && <ListDivider />}
              <ListRow
                tall
                icon={kindOf(device) === 'browser' ? 'globe' : kindOf(device) === 'iPad' ? 'pad' : 'phone'}
                label={deviceName(device)}
                detail={device.current ? `This ${kindOf(device)}` : `Last used ${timeAgoInSentence(device.lastSeenAt)}`}
                trailing={
                  device.current ? undefined : (
                    <Button
                      variant="text"
                      color={colors.danger}
                      label="Sign out"
                      accessibilityLabel={`Sign out ${deviceName(device)}`}
                      onPress={() => confirmSignOut(device)}
                      style={styles.signOut}
                    />
                  )
                }
              />
            </Fragment>
          ))}
        </ListSection>
      ) : devices.isError ? (
        <LoadError title="Can’t load your devices" error={devices.error} onRetry={() => devices.refetch()} />
      ) : (
        <View accessible accessibilityLabel="Loading your devices">
          <Skeleton style={styles.loading} />
        </View>
      )}
    </Screen>
  );
}

function kindOf({ deviceModel }: DeviceSession): 'phone' | 'iPad' | 'browser' {
  if (deviceModel === WEB_BROWSER) {
    return 'browser';
  }
  return deviceModel?.startsWith('iPad') ? 'iPad' : 'phone';
}

function deviceName(device: DeviceSession): string {
  return device.deviceModel ?? (device.platform === 'android' ? 'Android phone' : 'iPhone');
}

const styles = StyleSheet.create({
  title: {
    marginTop: 8,
  },
  intro: {
    marginTop: 8,
    marginBottom: 20,
  },
  // Lines the words up with the end of the card, not with the edge of their touch area
  signOut: {
    marginRight: -8,
  },
  loading: {
    height: 116,
    borderRadius: radii.card,
  },
});
