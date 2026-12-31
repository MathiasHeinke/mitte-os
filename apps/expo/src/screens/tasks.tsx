import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { Chips, Empty } from '@/components/list'
import { ListPage } from '@/components/page'
import { TaskRow } from '@/components/task-row'
import { T } from '@/components/text'
import { useWorkspace } from '@/data/workspace'
import { filterTasks, groupByStatus, statusNames } from '@/domain/tasks'
import type { TaskFilter } from '@/domain/tasks'
import type { Task, TaskStatus } from '@/domain/types'
import { isWeb, spacing } from '@/theme/tokens'

const filters: { value: TaskFilter; label: string; path: string }[] = [
  { value: 'open', label: 'Offen', path: '/aufgaben' },
  { value: 'mine', label: 'Meine', path: '/aufgaben/meine' },
  { value: 'help', label: 'Mithelfen', path: '/aufgaben/mithelfen' },
  { value: 'all', label: 'Alle', path: '/aufgaben/alle' }
]
/** Accepts the addresses of the web app, for example `/aufgaben/meine`. */
export const taskFilterFromPath = (segment?: string): TaskFilter =>
  filters.find(filter => filter.path.endsWith(`/${segment}`))?.value ?? 'open'

type Line = { id: string; status: TaskStatus; count: number } | Task
export function TasksScreen({ initialFilter = 'open' }: { initialFilter?: TaskFilter }) {
  const { data, profile } = useWorkspace()
  const [filter, setFilter] = useState(initialFilter)
  const lines: Line[] = groupByStatus(filterTasks(data.aufgaben, filter, profile.name))
    .flatMap(group => [{ id: group.status, status: group.status, count: group.tasks.length }, ...group.tasks])
  function change(next: TaskFilter) {
    if (isWeb) router.replace(filters.find(entry => entry.value === next)!.path as Href)
    else setFilter(next)
  }
  return (
    <ListPage<Line>
      title="Aufgaben" large data={lines} keyOf={line => line.id}
      actions={[{ label: 'Neue Aufgabe', icon: 'add', onPress: () => router.push('/aufgabe/neu') }]}
      top={<Chips label="Aufgaben filtern" options={filters} value={filter} onChange={change} />}
      empty={<Empty icon="tasks" text="Hier gibt es gerade keine Aufgaben." />}
      renderItem={({ item }) => 'count' in item
        ? <View style={styles.head}><T variant="heading" role="heading" aria-level={2}>{statusNames[item.status]}</T><T variant="small" muted>{item.count}</T></View>
        : <TaskRow task={item} />}
    />
  )
}
const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, paddingHorizontal: isWeb ? spacing.md : spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xs }
})
