import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';
import { router } from 'expo-router';
import * as yup from 'yup';
import { register, signIn } from '@/api/account';
import { ApiError } from '@/api/client';
import { AppText, Button, ErrorNote, LinkLine, Screen, ScreenHeader, TextField } from '@/components/ui';
import { useForm } from '@/hooks/use-form';
import { useGoBack } from '@/hooks/use-go-back';
import { errorMessage } from '@/lib/alerts';
import { comingTime } from '@/lib/time';
import { email, newPassword, passwordHint, personName } from '@/lib/validation';

const rules = yup.object({
  firstName: personName('First name'),
  lastName: personName('Last name'),
  email,
  password: newPassword,
});

export default function CreateAccountScreen() {
  const goBack = useGoBack();
  const form = useForm(rules, { firstName: '', lastName: '', email: '', password: '' });
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The email whose account is made, when only signing in failed
  const made = useRef<string | null>(null);
  const lastNameInput = useRef<TextInput>(null);
  const emailInput = useRef<TextInput>(null);
  const passwordInput = useRef<TextInput>(null);

  // Side by side, until the letters are too large for it
  const name = { flexGrow: 1, flexBasis: 130 * useWindowDimensions().fontScale };

  const submit = async () => {
    if (!form.validate()) {
      return;
    }
    setFailure(null);
    setBusy(true);
    const { values } = form;
    const address = values.email.trim();
    try {
      if (made.current !== address) {
        await register({
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
          email: address,
          password: values.password,
        });
        made.current = address;
      }
      await signIn(address, values.password);
      goBack();
    } catch (error) {
      if (made.current === address) {
        setFailure(`Your account is ready, but you’re not signed in yet. ${errorMessage(error)}`);
      } else if (error instanceof ApiError && error.status === 409) {
        form.reject('email', error.message);
      } else {
        setFailure(error instanceof ApiError && error.dailyLimit ? tooManyAccounts(error) : errorMessage(error));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Create your account" sheet scroll edges={['top', 'bottom']} header={<ScreenHeader close />}>
      <View style={styles.intro}>
        <AppText variant="display" accessibilityRole="header">
          Create your account
        </AppText>
        <AppText color="inkMuted">Your drawings are saved to your account, ready on any device.</AppText>
      </View>

      <View style={styles.fields}>
        <View style={styles.names}>
          <TextField
            label="First name"
            {...form.field('firstName')}
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => lastNameInput.current?.focus()}
            style={name}
          />
          <TextField
            ref={lastNameInput}
            label="Last name"
            {...form.field('lastName')}
            autoComplete="family-name"
            textContentType="familyName"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailInput.current?.focus()}
            style={name}
          />
        </View>
        <TextField
          ref={emailInput}
          label="Email"
          {...form.field('email')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordInput.current?.focus()}
        />
        <TextField
          ref={passwordInput}
          label="Password"
          helper={passwordHint}
          {...form.field('password')}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {failure && <ErrorNote message={failure} />}
      </View>

      <Button size="lg" label="Create account" onPress={submit} loading={busy} style={styles.submit} />
      <View style={styles.links}>
        <LinkLine words="Have an account?" label="Sign in" onPress={() => router.replace('/login')} />
      </View>
    </Screen>
  );
}

function tooManyAccounts({ retryAt }: ApiError): string {
  return `Your network has made its five new accounts for today. Try again ${retryAt ? comingTime(retryAt) : 'tomorrow'}.`;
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
  names: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    rowGap: 16,
  },
  submit: {
    marginTop: 26,
  },
  links: {
    marginTop: 12,
  },
});
