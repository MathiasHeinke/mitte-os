import { Stack } from 'expo-router'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { PageHeader } from '@/components/page'
import { colors, spacing } from '@/theme/tokens'

type Props = { title: string; subtitle?: string; onBack: () => void; list: ReactNode; composer: ReactNode }

// The edge effect of iOS 26 blurs the whole inverted list instead of its top.
const solidHeader = {
  headerTransparent: false, headerStyle: { backgroundColor: colors.background },
  scrollEdgeEffects: { top: 'hidden', bottom: 'hidden', left: 'hidden', right: 'hidden' }
} as const

/**
 * The list shrinks with the keyboard, so the newest message stays visible. The frame always ends at
 * the bottom of the screen. KeyboardAvoidingView measures it before the header takes its space on
 * Android and then leaves the composer behind the keyboard.
 */
export function ChatFrame({ title, list, composer }: Props) {
  const { bottom } = useSafeAreaInsets()
  const { height } = useReanimatedKeyboardAnimation()
  const rest = Math.max(bottom, spacing.sm)
  const aboveKeyboard = useAnimatedStyle(() => ({ paddingBottom: Math.max(rest, spacing.sm - height.value) }))
  return (
    <View style={styles.frame}>
      <PageHeader title={title} />
      <Stack.Screen options={solidHeader} />
      {list}
      <Animated.View style={[styles.composer, aboveKeyboard]}>{composer}</Animated.View>
    </View>
  )
}
const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.background },
  composer: { paddingHorizontal: spacing.md, paddingTop: spacing.xs }
})
