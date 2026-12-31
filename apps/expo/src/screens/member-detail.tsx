import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import { Avatar } from '@/components/avatar'
import { Button } from '@/components/button'
import { DiscussionRow } from '@/components/discussion-row'
import { Section } from '@/components/list'
import { Markdown } from '@/components/markdown'
import { Page } from '@/components/page'
import { TaskRow } from '@/components/task-row'
import { T } from '@/components/text'
import { useWorkspace } from '@/data/workspace'
import { directSlug } from '@/domain/conversations'
import { filterDiscussions } from '@/domain/discussions'
import { filterTasks } from '@/domain/tasks'
import { spacing } from '@/theme/tokens'

import { MissingScreen } from './missing'

export function MemberDetailScreen({ id }: { id: string }) {
  const { data, profile } = useWorkspace()
  const member = data.konten.find(entry => String(entry.konto) === id)
  if (!member) return <MissingScreen text="Dieses Mitglied gibt es nicht mehr." />
  const tasks = filterTasks(data.aufgaben, 'mine', member.name).slice(0, 5)
  const discussions = filterDiscussions(data.fragen, 'mine', member.name).slice(0, 5)
  return (
    <Page title={member.name}>
      <View style={styles.head}>
        <Avatar name={member.name} size={84} />
        {!!member.ort && <T muted>{member.ort}</T>}
        {member.konto !== profile.id && member.status === 'aktiv' && (
          <Button label="Nachricht schreiben" icon="messages" onPress={() => router.push(`/nachrichten/${encodeURIComponent(directSlug(member.name))}` as Href)} />
        )}
      </View>
      {!!member.beitrag && <Markdown content={member.beitrag} />}
      {tasks.length > 0 && <Section title="Offene Aufgaben">{tasks.map(task => <TaskRow key={task.id} task={task} />)}</Section>}
      {discussions.length > 0 && <Section title="Diskussionen">{discussions.map(entry => <DiscussionRow key={entry.id} discussion={entry} />)}</Section>}
    </Page>
  )
}
const styles = StyleSheet.create({ head: { alignItems: 'center', gap: spacing.md } })
