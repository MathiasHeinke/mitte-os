import { StyleSheet, View } from 'react-native'

import { useWorkspace } from '@/data/workspace'
import { priorityNames, statusNames, taskLabel } from '@/domain/tasks'
import type { Task, TaskStatus } from '@/domain/types'
import { colors } from '@/theme/tokens'

import { Avatar } from './avatar'
import { Icon } from './icon'
import { Row } from './list'

export function StatusMark({ status }: { status: TaskStatus }) {
  const filled = status === 'fertig' || status === 'abgelehnt'
  return (
    <View aria-hidden style={[
      styles.mark, status === 'arbeit' && styles.active, status === 'fertig' && styles.done, status === 'abgelehnt' && styles.rejected
    ]}>
      {filled ? <Icon name={status === 'fertig' ? 'check' : 'close'} size={12} color="#ffffff" /> : status === 'arbeit' && <View style={styles.dot} />}
    </View>
  )
}

export function TaskRow({ task }: { task: Task }) {
  const { data } = useWorkspace()
  const project = data.projekte.find(entry => entry.id === task.projekt)?.titel
  const details = [taskLabel(task), statusNames[task.status], task.prioritaet === 'hoch' && `Priorität ${priorityNames.hoch}`, project]
  return (
    <Row
      title={task.titel} subtitle={details.filter(Boolean).join(' · ')} href={`/aufgabe/${task.id}`}
      leading={<StatusMark status={task.status} />} trailing={task.person ? <Avatar name={task.person} size={26} /> : undefined}
    />
  )
}
const styles = StyleSheet.create({
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  active: { borderColor: colors.warning },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.warning },
  done: { borderColor: colors.success, backgroundColor: colors.success },
  rejected: { borderColor: colors.textMuted, backgroundColor: colors.textMuted }
})
