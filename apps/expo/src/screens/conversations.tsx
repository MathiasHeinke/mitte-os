import { router } from 'expo-router'
import { View } from 'react-native'

import { ConversationRow } from '@/components/conversation-row'
import { Empty } from '@/components/list'
import { ListPage } from '@/components/page'
import { useConversations } from '@/data/use-conversations'
import { useWorkspace } from '@/data/workspace'
import { listConversations } from '@/domain/conversations'

export function ConversationsScreen() {
  const { profile } = useWorkspace()
  const { active, idle } = listConversations(useConversations())
  return (
    <ListPage
      title="Nachrichten" large data={[...active, ...idle]} keyOf={room => room.slug} top={<View />}
      actions={[{ label: 'Neue Nachricht', icon: 'add', onPress: () => router.push('/nachrichten/neu') }]}
      empty={<Empty icon="messages" text="Hier erscheinen deine Gespräche." />}
      renderItem={({ item }) => <ConversationRow room={item} me={profile.name} />}
    />
  )
}
