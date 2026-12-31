import type { ReactNode } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'

export const Providers = ({ children }: { children: ReactNode }) =>
  <GestureHandlerRootView style={{ flex: 1 }}><KeyboardProvider>{children}</KeyboardProvider></GestureHandlerRootView>
