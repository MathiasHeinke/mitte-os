import { useLocalSearchParams } from 'expo-router'

import { TasksScreen, taskFilterFromPath } from '@/screens/tasks'

export default function FilteredTasks() {
  const { view } = useLocalSearchParams<{ view: string }>()
  return <TasksScreen key={view} initialFilter={taskFilterFromPath(view)} />
}
