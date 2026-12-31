import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { setDraft, useDraft } from '@/data/drafts'
import { newId } from '@/data/projects'
import { useInput, useWorkshopAction } from '@/data/workshop'
import { useWorkspace } from '@/data/workspace'
import { isDone } from '@/domain/tasks'
import type { Task } from '@/domain/types'
import { agents, parseAssignment } from '@/domain/workshop'
import type { Agent, Connection, Layout, Proposal, Work } from '@/domain/workshop'
import { colors, spacing } from '@/theme/tokens'

import { Button, IconButton } from './button'
import { Composer } from './composer'
import { Field } from './form'
import { Chips } from './list'
import { showError } from './notice'
import { T } from './text'

const options: { label: string; value: Connection }[] = [
  { label: 'Eigenes Abo', value: 'subscription' }, { label: 'API-Schlüssel', value: 'key' },
  { label: 'Lokal · MCP', value: 'local' }
]
const layouts: { label: string; value: Layout }[] = [
  { label: 'Kompakt', value: 'compact' }, { label: 'Mit Details', value: 'detail' }
]

export type Assignment = { parent?: Proposal; variant: boolean }
export type CommentActions = { busy: boolean; send: () => void }

export function TaskComposer({ task, work, edit, close, send, busy }: CommentActions & {
  task: Task; work?: Work; edit?: Assignment; close: (id?: string) => void
}) {
  const { profile } = useWorkspace()
  const preference = profile.projektprobe?.workshop?.preference
  const action = useWorkshopAction()
  const [id, setId] = useState(newId)
  const [settings, setSettings] = useState(false)
  const [selected, setSelected] = useState<Agent>()
  const [connection, setConnection] = useState<Connection>(preference?.connection ?? 'subscription')
  const [choice, setLayout] = useState<Layout>()
  const parent = edit?.parent
  const variant = edit?.variant ?? true
  const key = edit ? 'job/' + task.id + '/' + (parent?.id ?? 'new') + '/' + variant : 'task/' + task.id
  const draft = useDraft(key)
  const title = useInput('title/' + key)
  const assignment = parseAssignment(draft.text)
  const prompt = assignment?.prompt ?? draft.text.trim()
  const agent = selected ?? assignment?.agent ?? preference?.agent ?? 'Codex'
  const layout = choice ?? (/kompakt|einzeilig/i.test(prompt) ? 'compact'
    : /detail|trennlinie|mehrzeilig|umbruch/i.test(prompt) || parent?.output.layout === 'compact' ? 'detail' : 'compact')
  const proposal = (parent && !variant ? parent.title : title.value.trim()) || (layout === 'compact' ? 'Kompakt' : 'Mit Details')
  const enabled = !!work && !work.push && !isDone(task)
  const job = !!assignment || !!edit
  const access = options.find(o => o.value === connection)?.label

  function finish(result?: string) {
    if (!result && assignment && !edit) setDraft('job/' + task.id + '/new/true', { text: draft.text })
    if (result || (assignment && !edit)) setDraft(key, { text: '' })
    if (result) title.onChangeText('')
    setSettings(false)
    setId(newId())
    setLayout(undefined)
    setSelected(undefined)
    close(result)
  }
  async function submit() {
    if (!job) return send()
    if (!enabled) return showError('Der Auftrag braucht eine offene Aufgabe und deinen Projektbeitritt.')
    if (draft.images.length) return showError('Bitte entferne die Anhänge. Die Probe verarbeitet nur Text.')
    if (prompt.length > 1000) return showError('Bitte kürze den Auftrag auf 1.000 Zeichen.')
    if (await action.submit({ kind: 'run', id, task: task.id, source: work.source, agent, connection, layout,
      title: proposal, prompt: prompt || task.titel, variant, parent: parent?.id })) finish(id)
  }

  return <>
    {job && enabled && <View style={styles.group}>
      {settings && <View style={styles.settings}>
        <Chips label="Agent" value={agent} options={agents.map(value => ({ value, label: value }))} onChange={setSelected} />
        <Chips label="Zugang" value={connection} options={options} onChange={setConnection} />
        <T muted variant="small">Nur Simulation. Keine Anmeldung, keine Schlüssel und keine Kosten.</T>
        <Chips label="Beispiel" value={layout} options={layouts} onChange={setLayout} />
        {(!parent || variant) && <Field label="Name des Vorschlags" {...title} maxLength={60} placeholder={proposal} />}
      </View>}
      <View style={styles.line}>
        <Button label={agent + ' · ' + access} icon={settings ? 'up' : 'down'} variant="plain" onPress={() => setSettings(!settings)} />
        <T style={styles.grow} muted variant="small" numberOfLines={1}>{parent ? parent.title + ' V' + parent.version : 'Privat'} · Simulation</T>
        <IconButton label="Auftrag schließen" icon="close" disabled={action.busy} onPress={() => finish()} />
      </View>
      {!!action.error && <T color={colors.warning} role="alert">{action.error}</T>}
    </View>}
    <Composer key={key} draftKey={key} autoFocus={!!edit} placeholder={edit ? 'Was soll sich ändern?' : 'Kommentar schreiben'}
      busy={busy || action.busy} disabled={action.busy} sendLabel={job ? 'Entwurf simulieren' : 'Kommentar senden'}
      leading={job && enabled && !draft.images.length
        ? (assignment ? null : <T style={styles.mention} variant="label" color={colors.accent}>@mitte</T>)
        : undefined}
      onSend={submit} />
  </>
}
const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grow: { flex: 1 },
  group: { gap: spacing.xs, paddingBottom: spacing.xs },
  settings: { borderTopWidth: 1, borderTopColor: colors.line, padding: spacing.sm },
  mention: { padding: spacing.sm }
})
