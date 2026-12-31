import { StyleSheet, View } from 'react-native'

import { MessagesLayout } from '@/components/chat/messages-layout'
import { Empty } from '@/components/list'

export function ConversationsScreen() {
  return (
    <MessagesLayout>
      <View style={styles.empty}><Empty icon="messages" text="Wähle ein Gespräch aus oder beginne ein neues." /></View>
    </MessagesLayout>
  )
}
const styles = StyleSheet.create({ empty: { flex: 1, justifyContent: 'center' } })
