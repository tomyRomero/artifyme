import { Alert, Platform, type AlertButton } from 'react-native';
import { ApiError } from '@/api/client';

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

// react-native-web's Alert does nothing. A browser dialog has one button, or a yes and a no.
export function showAlert(title: string, message: string, buttons: AlertButton[] = []) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }
  const text = `${title}\n\n${message}`;
  const yes = buttons.find((button) => button.style !== 'cancel');
  if (!yes) {
    window.alert(text);
    return;
  }
  const no = buttons.find((button) => button.style === 'cancel');
  const chosen = window.confirm(text) ? yes : no;
  chosen?.onPress?.();
}

// Stays quiet when the session ended, since that was already announced
export function alertError(title: string, error: unknown) {
  if (error instanceof ApiError && error.sessionEnded) {
    return;
  }
  if (!(error instanceof ApiError)) {
    console.error(error);
  }
  showAlert(title, errorMessage(error));
}
