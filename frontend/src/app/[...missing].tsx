import { router } from 'expo-router';
import { EmptyState, MarkSheet, Screen } from '@/components/ui';

export default function NotFoundScreen() {
  return (
    <Screen title="Nothing here" scroll edges={['top', 'bottom']}>
      <EmptyState
        picture={<MarkSheet mark="question" tilt={-4} />}
        title="Nothing here"
        body="This page doesn’t exist."
        action={{ label: 'Go to My drawings', onPress: () => router.replace('/') }}
      />
    </Screen>
  );
}
