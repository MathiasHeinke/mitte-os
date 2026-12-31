import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'

import { Button } from '@/components/button'
import { T } from '@/components/text'
import { colors, contentWidth, spacing } from '@/theme/tokens'

type Props = { title: string; subtitle?: string; onBack: () => void; list: ReactNode; composer: ReactNode }
export function ChatFrame({ title, subtitle, onBack, list, composer }: Props) {
  const { width } = useWindowDimensions()
  useEffect(() => { document.title = `${title} · MITTE OS` }, [title])
  return (
    <View style={styles.frame}>
      <View style={styles.head}>
        {width < 1000 && <Button variant="plain" label="Zurück" onPress={onBack} />}
        <View style={styles.names}>
          <T variant="heading" role="heading" aria-level={2} numberOfLines={1}>{title}</T>
          {!!subtitle && <T variant="small" muted numberOfLines={1}>{subtitle}</T>}
        </View>
      </View>
      {list}
      <View style={styles.composer}>{composer}</View>
    </View>
  )
}
const styles = StyleSheet.create({
  frame: { flex: 1, minHeight: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: 56, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.line },
  names: { flex: 1, minWidth: 0 },
  composer: { width: '100%', maxWidth: contentWidth, marginHorizontal: 'auto', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, paddingTop: spacing.xs }
})
