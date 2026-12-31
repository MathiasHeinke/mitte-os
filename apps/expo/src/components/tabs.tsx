import { NativeTabs } from 'expo-router/native-tabs'

import { useConversations } from '@/data/use-conversations'
import { colors } from '@/theme/tokens'

/** The tab bar of the operating system, with Liquid Glass on iOS 26 and Material 3 on Android. */
export function AppTabs() {
  const unread = useConversations().reduce((sum, room) => sum + room.unread.length, 0)
  return (
    <NativeTabs tintColor={colors.accent} {...(process.env.EXPO_OS === 'android' && { backgroundColor: colors.sidebar, indicatorColor: colors.accentSoft })}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        <NativeTabs.Trigger.Label>Start</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(tasks)">
        <NativeTabs.Trigger.Icon sf={{ default: 'checkmark.circle', selected: 'checkmark.circle.fill' }} md="task_alt" />
        <NativeTabs.Trigger.Label>Aufgaben</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(discussions)">
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }} md="forum" />
        <NativeTabs.Trigger.Label>Fragen</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(messages)">
        <NativeTabs.Trigger.Icon sf={{ default: 'envelope', selected: 'envelope.fill' }} md="mail" />
        <NativeTabs.Trigger.Label>Nachrichten</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Badge hidden={!unread}>{String(Math.min(unread, 99))}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(more)">
        <NativeTabs.Trigger.Icon sf="ellipsis" md="more_horiz" />
        <NativeTabs.Trigger.Label>Mehr</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}
