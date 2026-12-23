import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import * as yup from 'yup';
import { deleteAccount } from '@/api/account';
import { ApiError } from '@/api/client';
import { SamplePicture } from '@/components/artwork/SamplePicture';
import {
  AppText,
  Button,
  EmptyState,
  ErrorNote,
  MarkSheet,
  Screen,
  ScreenHeader,
  SideBySide,
  TextField,
} from '@/components/ui';
import { useForm } from '@/hooks/use-form';
import { useRoomBeside } from '@/hooks/use-room';
import { errorMessage } from '@/lib/alerts';
import { useSession } from '@/lib/session';

const rules = yup.object({
  password: yup.string().required('Enter your password'),
});

export default function DeleteAccountScreen() {
  const form = useForm(rules, { password: '' });
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const signedOut = useSession().status === 'signedOut';

  // Deleting signs out too, and there is still something to say
  if (signedOut && !busy && !deleted) {
    return <Redirect href="/" />;
  }

  const submit = async () => {
    if (!form.validate()) {
      return;
    }
    setFailure(null);
    setBusy(true);
    try {
      await deleteAccount(form.values.password);
      setDeleted(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        form.reject('password', error.message);
      } else {
        setFailure(errorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  };

  if (deleted) {
    return (
      <Screen title="Delete account" scroll footer={<Button size="lg" label="Done" onPress={() => router.back()} />}>
        <EmptyState
          picture={<MarkSheet mark="tick" tilt={3} />}
          top={132}
          gap={55}
          title="Account deleted"
          body="Your drawings are gone, and every device was signed out. Thanks for drawing with ArtifyMe."
        />
      </Screen>
    );
  }

  return (
    <Screen title="Delete account" scroll wide edges={['top', 'bottom']} header={<ScreenHeader />}>
      <SideBySide
        before={
          <AppText variant="display" accessibilityRole="header" style={styles.title}>
            Delete account
          </AppText>
        }
        picture={<Goodbye />}
      >
        <AppText variant="row">
          Every drawing and painting goes with it, and every device is signed out. This can’t be undone.
        </AppText>

        <View style={styles.fields}>
          <TextField
            label="Password"
            helper="To be sure it’s you"
            {...form.field('password')}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {failure && <ErrorNote message={failure} />}
        </View>

        <Button
          size="lg"
          variant="destructive"
          label="Delete account"
          onPress={submit}
          loading={busy}
          style={styles.submit}
        />
      </SideBySide>
    </Screen>
  );
}

// Some of what goes with the account
function Goodbye() {
  const room = useRoomBeside();
  const at = (left: number, top: number) => ({ position: 'absolute' as const, left: left * room, top: top * room });

  return (
    <View
      style={[styles.pictures, { width: 362 * room, height: 250 * room }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <SamplePicture painting="sunflowers" tilt={-8} width={130 * room} style={at(26, 12)} />
      <SamplePicture painting="rocket" tilt={9} width={130 * room} style={at(206, 10)} />
      <SamplePicture painting="lake" tilt={1} width={134 * room} style={at(114, 28)} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    marginTop: 8,
  },
  pictures: {
    alignSelf: 'center',
    marginTop: 20,
  },
  fields: {
    gap: 16,
    marginTop: 20,
  },
  submit: {
    marginTop: 22,
  },
});
