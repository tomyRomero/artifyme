import { ApiError } from '@/api/client';
import { EmptyState, MarkSheet } from '@/components/ui';

interface LoadErrorProps {
  title: string;
  error: unknown;
  onRetry: () => void;
  // From the top of the space to the picture
  top?: number;
}

export function LoadError({ title, error, onRetry, top }: LoadErrorProps) {
  const unreachable = error instanceof ApiError && error.status === 0;

  return (
    <EmptyState
      picture={<MarkSheet mark="noConnection" tilt={4} />}
      top={top}
      actionGap={52}
      title={unreachable ? "Can't reach ArtifyMe" : title}
      body={
        unreachable
          ? 'Your drawings are safe. Check your connection.'
          : 'Something went wrong on our side. Try again shortly.'
      }
      action={{ label: 'Try again', onPress: onRetry }}
    />
  );
}
