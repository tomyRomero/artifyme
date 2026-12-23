import { signOut } from '@/api/account';
import { showAlert } from '@/lib/alerts';
import { useUnfinished } from '@/lib/drawing';

// Asks first when a drawing would be lost
export function useSignOut(): (keepFor?: { email: string }) => void {
  const unfinished = useUnfinished();

  return (keepFor) => {
    if (!unfinished) {
      signOut(keepFor);
      return;
    }
    showAlert('Sign out without your drawing?', 'The drawing you haven’t colored in yet will be gone.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut(keepFor) },
    ]);
  };
}
