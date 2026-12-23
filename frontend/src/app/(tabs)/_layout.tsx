import { type ColorValue } from 'react-native';
import { router, Tabs } from 'expo-router';
import { AppText, Icon, IconButton, type IconName } from '@/components/ui';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

// Color alone can't show which tab is selected
function tabIcon(resting: IconName, selected: IconName) {
  return function TabIcon({ focused, color, size }: { focused: boolean; color: ColorValue; size: number }) {
    return <Icon name={focused ? selected : resting} color={color} size={size} />;
  };
}

// Capped, because the tab bar's height is fixed
function tabLabel(text: string) {
  return function TabLabel({ color }: { color: ColorValue }) {
    return (
      <AppText variant="tab" maxFontSizeMultiplier={1.4} style={{ color }}>
        {text}
      </AppText>
    );
  };
}

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerTitle: () => <AppText variant="title2">ArtifyMe</AppText>,
        headerTitleAlign: 'left',
        headerRight: () => (
          <IconButton
            icon="info"
            accessibilityLabel="About ArtifyMe"
            onPress={() => router.push('/about')}
            style={{ marginRight: spacing.sm }}
          />
        ),
        headerStyle: { backgroundColor: colors.wall },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.wall },
        tabBarActiveTintColor: colors.button,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.cardLine },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Gallery',
          tabBarIcon: tabIcon('drawings', 'drawings'),
          tabBarLabel: tabLabel('Gallery'),
        }}
      />
      {/* Create opens the studio as a modal instead */}
      <Tabs.Screen
        name="create"
        options={{ title: 'Create', tabBarIcon: tabIcon('pencil', 'pencil'), tabBarLabel: tabLabel('Create') }}
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.push('/studio');
          },
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          // It has its own bar, whose title collapses as the settings scroll
          headerShown: false,
          tabBarIcon: tabIcon('me', 'me'),
          tabBarLabel: tabLabel('Profile'),
        }}
      />
    </Tabs>
  );
}
