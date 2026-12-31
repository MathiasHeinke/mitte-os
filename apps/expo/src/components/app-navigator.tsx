import { Stack } from 'expo-router'

import { headerOptions } from './header-options'
import { useLocalNotifications } from './local-notifications'

/** Details open above the tab bar and always lead back to the tabs. */
export function AppNavigator() {
  useLocalNotifications()
  return (
    <Stack screenOptions={{ ...headerOptions, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'MITTE OS' }} />
      <Stack.Screen name="task/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="question/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="messages/new" options={{ presentation: 'modal' }} />
    </Stack>
  )
}
