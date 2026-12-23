import { useEffect } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { CrayonBox } from '@/components/canvas/CrayonBox';
import { Button, EmptyState, Screen } from '@/components/ui';
import { useBackButton } from '@/hooks/use-back-button';
import { useSignOut } from '@/hooks/use-sign-out';
import { useBiometrics } from '@/lib/biometrics';

// The prompt opens by itself; Unlock retries after a cancel, and Sign out is the way back to a password
export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const name = useBiometrics().data?.name ?? 'Face ID';
  const signOut = useSignOut();

  useEffect(() => {
    onUnlock();
  }, [onUnlock]);

  // It would go back in the app under the lock
  useBackButton(() => BackHandler.exitApp());

  return (
    <View testID="lock-screen" accessibilityViewIsModal style={StyleSheet.absoluteFill}>
      <Screen
        wall="gallery"
        scroll
        footer={
          <View style={styles.actions}>
            <Button size="lg" icon={name === 'Face ID' ? 'face' : 'lock'} label="Unlock" onPress={onUnlock} />
            <Button size="lg" variant="secondary" label="Sign out" onPress={() => signOut()} />
          </View>
        }
      >
        <EmptyState
          large
          picture={<CrayonBox />}
          top={92}
          gap={60}
          title="ArtifyMe is locked"
          body={`Unlock with ${name} or your passcode.`}
        />
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: 12,
  },
});
