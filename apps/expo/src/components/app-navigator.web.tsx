import { Slot, usePathname } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { useConversations } from '@/data/use-conversations'
import { useWorkspace } from '@/data/workspace'
import { webAreas } from '@/screens/more'
import { colors, spacing } from '@/theme/tokens'

import { Avatar } from './avatar'
import { IconButton } from './button'
import { Icon } from './icon'
import type { IconName } from './icon-names'
import { Badge, Row } from './list'
import { openLink } from './open-link'
import { T } from './text'

const areas: { label: string; icon: IconName; href: '/start' | '/aufgaben' | '/fragen' | '/nachrichten' | '/mitglieder'; match: RegExp }[] = [
  { label: 'Start', icon: 'home', href: '/start', match: /^\/start/ },
  { label: 'Aufgaben', icon: 'tasks', href: '/aufgaben', match: /^\/aufgabe/ },
  { label: 'Diskussionen', icon: 'discussions', href: '/fragen', match: /^\/(frage|abgeschlossen)/ },
  { label: 'Nachrichten', icon: 'messages', href: '/nachrichten', match: /^\/nachrichten/ },
  { label: 'Mitglieder', icon: 'members', href: '/mitglieder', match: /^\/mitglieder/ }
]

export function AppNavigator() {
  const path = usePathname()
  const { width } = useWindowDimensions()
  const { profile, offline } = useWorkspace()
  // Remembers where the menu was opened, so every navigation closes it.
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const unread = useConversations().reduce((sum, room) => sum + room.unread.length, 0)
  const wide = width >= 820
  const open = openedAt === path
  const navigation = (
    <View role="navigation" aria-label="Hauptnavigation" style={[styles.sidebar, !wide && styles.drawer]}>
      <T variant="heading" style={styles.brand}>MITTE OS</T>
      {areas.map(area => (
        <Row
          key={area.href} compact title={area.label} href={area.href} selected={area.match.test(path)} leading={<Icon name={area.icon} />}
          trailing={area.icon === 'messages' ? <Badge count={unread} /> : undefined}
        />
      ))}
      <T variant="small" muted style={styles.group}>Weitere Bereiche</T>
      {webAreas.map(area => <Row key={area.path} compact title={area.label} leading={<Icon name={area.icon} />} onPress={() => { void openLink(area.path) }} />)}
      <View style={styles.space} />
      <Row compact title={profile.name} lines={1} href="/konto" selected={path === '/konto'} leading={<Avatar name={profile.name} size={26} />} />
    </View>
  )
  return (
    <View style={[styles.shell, !wide && styles.column]}>
      {wide ? navigation : (
        <View style={styles.bar}>
          <IconButton label={open ? 'Menü schließen' : 'Menü öffnen'} icon={open ? 'close' : 'more'} onPress={() => setOpenedAt(open ? null : path)} />
          <T variant="label" style={styles.space}>MITTE OS</T>
          <Badge count={unread} />
        </View>
      )}
      <View role="main" style={styles.main}>
        {offline && <View role="status" style={styles.offline}><T variant="small">Der Dienst ist nicht erreichbar. Du siehst den letzten Stand.</T></View>}
        <Slot />
      </View>
      {!wide && open && (
        <>
          <Pressable aria-label="Menü schließen" style={styles.backdrop} onPress={() => setOpenedAt(null)} />
          {navigation}
        </>
      )}
    </View>
  )
}
const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row' },
  column: { flexDirection: 'column' },
  sidebar: { width: 236, padding: spacing.sm, backgroundColor: colors.sidebar, borderRightWidth: 1, borderRightColor: colors.line, overflow: 'scroll' },
  drawer: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 280 },
  backdrop: { position: 'absolute', inset: 0, backgroundColor: colors.overlay },
  brand: { padding: spacing.md },
  group: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.xs },
  space: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: 48, paddingHorizontal: spacing.md, backgroundColor: colors.sidebar, borderBottomWidth: 1, borderBottomColor: colors.line },
  main: { flex: 1, minWidth: 0, minHeight: 0 },
  offline: { padding: spacing.sm, alignItems: 'center', backgroundColor: '#f3dfd2' }
})
