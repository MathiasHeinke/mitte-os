import { useState } from 'react'
import { FlatList, Pressable, StyleSheet, View } from 'react-native'

import { longPressFeedback } from '@/components/haptics'
import { T } from '@/components/text'
import { spacing } from '@/theme/tokens'

import { Bubble, DaySeparator, UnreadLine } from './bubble'
import { MessageSheet } from './message-sheet'
import type { ChatMessage, MessageListProps } from './types'

/** Inverted native list: it opens at the newest message and keeps its place when older ones load. */
export function MessageList({ rows, group, features, typing, account, ...handlers }: MessageListProps) {
  const [selected, setSelected] = useState<ChatMessage | null>(null)
  return (
    <>
      <FlatList
        inverted data={rows.toReversed()} keyExtractor={row => row.message.id} style={styles.list} contentContainerStyle={styles.content}
        keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
        ListHeaderComponent={typing ? <T variant="small" muted accessibilityLiveRegion="polite" style={styles.typing}>{typing}</T> : undefined}
        renderItem={({ item }) => (
          <View>
            {item.newDay && <DaySeparator time={item.message.zeit} />}
            {item.firstUnread && <UnreadLine />}
            <Pressable
              onLongPress={() => { longPressFeedback(); setSelected(item) }} delayLongPress={280}
              accessibilityActions={[{ name: 'longpress', label: 'Aktionen anzeigen' }]} onAccessibilityAction={() => setSelected(item)}
            >
              <Bubble row={item} group={group} account={account} {...handlers} />
            </Pressable>
          </View>
        )}
      />
      <MessageSheet row={selected} features={features} account={account} onClose={() => setSelected(null)} {...handlers} />
    </>
  )
}
const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  typing: { paddingTop: spacing.sm }
})
