import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as yup from 'yup';
import { signIn, signInWithSaved } from '@/api/account';
import { ApiError } from '@/api/client';
import { CrayonRow } from '@/components/canvas/CrayonRow';
import { AppText, Button, ErrorNote, LinkLine, Screen, ScreenHeader, TextField } from '@/components/ui';
import { useForm } from '@/hooks/use-form';
import { useGoBack } from '@/hooks/use-go-back';
import { errorMessage, showAlert } from '@/lib/alerts';
import { promptBiometrics, useBiometrics } from '@/lib/biometrics';
import { usePreferences } from '@/lib/preferences';
import { session } from '@/lib/session';
import { email } from '@/lib/validation';

const rules = yup.object({
  email,
  password: yup.string().required('Password is required'),
});

const savedSignIn = ['saved-sign-in'];

export default function SignInScreen() {
  const goBack = useGoBack();
  const form = useForm(rules, { email: '', password: '' });
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState<'password' | 'biometrics' | null>(null);
  const passwordInput = useRef<TextInput>(null);
  const preferences = usePreferences();
  const queryClient = useQueryClient();

  const biometrics = useBiometrics().data;
  const name = biometrics?.name ?? 'Face ID';
  const stored = useQuery({ queryKey: savedSignIn, queryFn: () => session.saved(), gcTime: 0 });
  const saved = biometrics?.available ? (stored.data ?? null) : null;

  const signInWithBiometrics = async () => {
    setFailure(null);
    setBusy('biometrics');
    try {
      const outcome = await signInWithSaved('Sign in to ArtifyMe');
      if (outcome === 'signedIn') {
        goBack();
      } else if (outcome === 'ended') {
        await queryClient.invalidateQueries({ queryKey: savedSignIn });
        setFailure(`${name} sign-in has ended. Sign in with your password.`);
      }
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  // Asked once on opening. The email is filled in too, for when Face ID is turned down.
  const askOnOpening = useEffectEvent((savedEmail: string) => {
    form.setValue('email', savedEmail);
    signInWithBiometrics();
  });
  const asked = useRef(false);
  useEffect(() => {
    if (saved && !asked.current) {
      asked.current = true;
      askOnOpening(saved.email);
    }
  }, [saved]);

  const forget = async () => {
    await session.forgetSaved();
    await queryClient.invalidateQueries({ queryKey: savedSignIn });
    form.setValue('email', '');
  };

  const submit = async () => {
    if (!form.validate()) {
      return;
    }
    setFailure(null);
    setBusy('password');
    try {
      await signIn(form.values.email.trim(), form.values.password);
      if (biometrics?.available && !preferences.biometricSignIn && !preferences.biometricSignInOffered) {
        offerBiometricSignIn(name, (on) =>
          on ? preferences.setBiometricSignIn(true) : preferences.dismissBiometricSignInOffer(),
        );
      }
      goBack();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        form.reject('password', 'Wrong email or password. Try again.');
      } else {
        setFailure(errorMessage(error));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Sign in" sheet scroll header={<ScreenHeader close />} below={<CrayonRow />}>
      <AppText variant="display" accessibilityRole="header" style={styles.title}>
        Welcome back
      </AppText>

      <View style={styles.fields}>
        <TextField
          label="Email"
          {...form.field('email')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          // "username" pairs it with the password for Keychain autofill
          textContentType="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordInput.current?.focus()}
        />
        <TextField
          ref={passwordInput}
          label="Password"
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
        label="Sign in"
        onPress={submit}
        loading={busy === 'password'}
        disabled={busy === 'biometrics'}
        style={styles.submit}
      />
      {saved && (
        <Button
          size="lg"
          variant="secondary"
          icon="face"
          label={`Sign in with ${name}`}
          accessibilityLabel={`Sign in as ${saved.email} with ${name}`}
          onPress={signInWithBiometrics}
          loading={busy === 'biometrics'}
          disabled={busy === 'password'}
          style={styles.biometrics}
        />
      )}
      <View style={styles.links}>
        <LinkLine words="New here?" label="Create an account" onPress={() => router.replace('/signup')} />
        {saved && (
          <LinkLine
            words="Not you?"
            label="Use another account"
            accessibilityLabel={`Forget ${saved.email}`}
            onPress={forget}
          />
        )}
      </View>
    </Screen>
  );
}

function offerBiometricSignIn(name: string, answer: (on: boolean) => void) {
  showAlert(`Sign in with ${name} next time?`, `When you sign out, ${name} signs you back in without your password.`, [
    { text: 'Not now', style: 'cancel', onPress: () => answer(false) },
    { text: 'Turn on', onPress: async () => answer(await promptBiometrics(`Use ${name} with ArtifyMe`)) },
  ]);
}

const styles = StyleSheet.create({
  title: {
    marginTop: 8,
  },
  fields: {
    gap: 16,
    marginTop: 22,
  },
  submit: {
    marginTop: 24,
  },
  biometrics: {
    marginTop: 12,
  },
  links: {
    marginTop: 12,
    marginBottom: 24,
  },
});
