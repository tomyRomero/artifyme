import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { minTouchTarget } from '@/theme/tokens';
import { IconButton } from './IconButton';

interface ScreenHeaderProps {
  close?: boolean;
  onLeave?: () => void;
  // What the button says, when it isn't just Back or Close
  leaveLabel?: string;
  children?: ReactNode;
}

export function ScreenHeader({
  close = false,
  onLeave = () => router.back(),
  leaveLabel,
  children,
}: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <IconButton
        icon={close ? 'close' : 'back'}
        accessibilityLabel={leaveLabel ?? (close ? 'Close' : 'Back')}
        onPress={onLeave}
        style={styles.leave}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: minTouchTarget,
  },
  // Lines the icon up with the words below, not with the edge of its touch area
  leave: {
    marginLeft: -10,
  },
});
