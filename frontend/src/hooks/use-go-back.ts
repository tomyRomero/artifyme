import { router, useNavigation } from 'expo-router';

// For after a wait. By then the screen may be closed, and going back would close another one.
export function useGoBack(): () => void {
  const navigation = useNavigation();
  return () => {
    if (navigation.isFocused()) {
      router.back();
    }
  };
}
