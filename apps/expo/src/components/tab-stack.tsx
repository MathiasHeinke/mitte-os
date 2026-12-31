import { Stack } from 'expo-router'

import { colors } from '@/theme/tokens'

import { headerOptions } from './header-options'

/** Every tab has its own native header with a large title. */
export default function TabStack() {
  return <Stack screenOptions={{ ...headerOptions, headerLargeTitle: true, headerLargeTitleStyle: { color: colors.text } }} />
}
