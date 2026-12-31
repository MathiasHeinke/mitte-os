import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native'

import { IconButton } from '@/components/button'
import { ConversationRow } from '@/components/conversation-row'
import { T } from '@/components/text'
import { useConversations } from '@/data/use-conversations'
import { useWorkspace } from '@/data/workspace'
import { listConversations } from '@/domain/conversations'
import { colors, spacing } from '@/theme/tokens'

/** Wide windows show the list next to the conversation, narrow ones only one of them. */
export function MessagesLayout({ children, slug }: { children: ReactNode; slug?: string }) {
  const { profile } = useWorkspace()
  const { width } = useWindowDimensions()
  const { active, idle } = listConversations(useConversations())
  const split = width >= 1000
  const list = (
    <View role="navigation" aria-label="Gespräche" style={[styles.list, split ? styles.fixed : styles.full]}>
      <View style={styles.head}>
        <T variant="heading" role="heading" aria-level={1} style={styles.title}>Nachrichten</T>
        <IconButton label="Neue Nachricht" icon="add" onPress={() => router.push('/nachrichten/neu')} />
      </View>
      <FlatList
        data={[...active, ...idle]} keyExtractor={room => room.slug} contentContainerStyle={styles.rows}
        renderItem={({ item }) => <ConversationRow room={item} me={profile.name} selected={item.slug === slug} />}
      />
    </View>
  )
  return (
    <View style={styles.layout}>
      {(split || !slug) && list}
      {(split || !!slug) && <View style={styles.content}>{children}</View>}
    </View>
  )
}
const styles = StyleSheet.create({
  layout: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  list: { borderRightWidth: 1, borderRightColor: colors.line },
  fixed: { width: 300 },
  full: { flex: 1, borderRightWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: spacing.lg },
  title: { flex: 1 },
  rows: { paddingHorizontal: spacing.sm, paddingBottom: spacing.lg },
  content: { flex: 1, minWidth: 0 }
})
