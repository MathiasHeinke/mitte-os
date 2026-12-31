import { useLocalSearchParams } from 'expo-router'

import { Row, Section } from '@/components/list'
import { Page } from '@/components/page'
import { ProjectTree } from '@/components/project-tree'
import { TaskRow } from '@/components/task-row'
import { T } from '@/components/text'
import { useProject } from '@/data/projects'
import { MissingScreen } from '@/screens/missing'

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { project, data, profile } = useProject(id)
  if (!profile.projektprobe || !project) return <MissingScreen text="Projekt nicht verfügbar." />
  const tasks = data.aufgaben.filter(t => t.projekt === id)
  const team = data.teams.find(t => t.id === project.team)
  return (
    <Page title={project.titel}>
      {!!project.ziel && <T>{project.ziel}</T>}
      {team && <Row title={team.name} subtitle="Team" href={`/team-room/${team.id}`} />}
      {!!project.frage && <Row title="Zur ursprünglichen Diskussion" href={`/question/${project.frage}`} />}
      <Section title="Gespräche"><ProjectTree key={id} id={id} /></Section>
      <Section title="Aufgaben" action={{ label: 'Neue Aufgabe', href: { pathname: '/task/new', params: { project: id } } }}>
        {tasks.map(task => <TaskRow key={task.id} task={task} />)}
        {!tasks.length && <T muted>Noch keine Aufgaben.</T>}
      </Section>
    </Page>
  )
}
