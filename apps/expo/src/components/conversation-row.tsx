import type { Href } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import type { Conversation } from '@/domain/conversations'
import { plainText } from '@/domain/markdown'
import { clock, dayKey, fullDate } from '@/domain/time'

import { Avatar, AvatarPair } from './avatar'
import { Badge, Row } from './list'
import { T } from './text'

const shortTime = (time: number) => (dayKey(time) === dayKey(Date.now()) ? clock(time) : fullDate(time))

export function ConversationRow({ room, me, selected }: { room: Conversation; me: string; selected?: boolean }) {
  const last = room.messages.at(-1)
  const sender = !last ? '' : last.von === me ? 'Du: ' : room.groupStart ? `${last.von.split(' ')[0]}: ` : ''
  return (
    <Row
      title={room.name} lines={1} strong={room.unread.length > 0} selected={selected} href={`/nachrichten/${encodeURIComponent(room.slug)}` as Href}
      subtitle={last ? sender + (last.anruf ? 'Verpasster Anruf' : plainText(last.inhalt)) : undefined}
      leading={room.groupStart ? <AvatarPair names={room.members} /> : <Avatar name={room.name} />}
      trailing={last && <View style={styles.side}><T variant="small" muted>{shortTime(last.zeit)}</T><Badge count={room.unread.length} /></View>}
    />
  )
}
const styles = StyleSheet.create({ side: { alignItems: 'flex-end', gap: 2 } })
