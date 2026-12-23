import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { router } from 'expo-router';
import * as yup from 'yup';
import { changePassword } from '@/api/account';
import { ApiError } from '@/api/client';
import { AppText, Button, EmptyState, ErrorNote, MarkSheet, Screen, ScreenHeader, TextField } from '@/components/ui';
import { useForm } from '@/hooks/use-form';
import { errorMessage } from '@/lib/alerts';
import { newPassword, passwordHint } from '@/lib/validation';

const rules = yup.object({
  currentPassword: yup.string().required('Enter your current password'),
  newPassword,
});

export default function ChangePasswordScreen() {
  const form = useForm(rules, { currentPassword: '', newPassword: '' });
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);
  const newPasswordInput = useRef<TextInput>(null);

  const submit = async () => {
    if (!form.validate()) {
      return;
    }
    setFailure(null);
    setBusy(true);
    try {
      await changePassword(form.values.currentPassword, form.values.newPassword);
      setChanged(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        form.reject('currentPassword', error.message);
      } else {
        setFailure(errorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  };

  if (changed) {
    return (
      <Screen title="Change password" scroll footer={<Button size="lg" label="Done" onPress={() => router.back()} />}>
        <EmptyState
          picture={<MarkSheet mark="tick" tilt={3} />}
          top={132}
          gap={55}
          title="Password changed"
          body={'Your other devices were signed out.\nThis one stays signed in.'}
        />
      </Screen>
    );
  }

  return (
    <Screen title="Change password" scroll edges={['top', 'bottom']} header={<ScreenHeader />}>
      <View style={styles.intro}>
        <AppText variant="display" accessibilityRole="header">
          Change password
        </AppText>
        <AppText color="inkMuted">Your other devices will be signed out.</AppText>
      </View>

      <View style={styles.fields}>
        <TextField
          label="Current password"
          {...form.field('currentPassword')}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => newPasswordInput.current?.focus()}
        />
        <TextField
          ref={newPasswordInput}
          label="New password"
          helper={passwordHint}
          {...form.field('newPassword')}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {failure && <ErrorNote message={failure} />}
      </View>

      <Button size="lg" label="Change password" onPress={submit} loading={busy} style={styles.submit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: 8,
    marginTop: 8,
  },
  fields: {
    gap: 16,
    marginTop: 22,
  },
  submit: {
    marginTop: 26,
  },
});
