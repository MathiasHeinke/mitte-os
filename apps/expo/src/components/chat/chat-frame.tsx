import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { PageHeader } from '@/components/page'
import { colors, spacing } from '@/theme/tokens'

type Props = { title: string; subtitle?: string; onBack: () => void; list: ReactNode; composer: ReactNode }

/** The list shrinks with the keyboard, so the newest message stays visible. */
export function ChatFrame({ title, list, composer }: Props) {
  const { bottom } = useSafeAreaInsets()
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={-Math.max(0, bottom - spacing.sm)} style={styles.frame} automaticOffset>
      <PageHeader title={title} />
      {list}
      <View style={[styles.composer, { paddingBottom: Math.max(bottom, spacing.sm) }]}>{composer}</View>
    </KeyboardAvoidingView>
  )
}
const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.background },
  composer: { paddingHorizontal: spacing.md, paddingTop: spacing.xs }
})
