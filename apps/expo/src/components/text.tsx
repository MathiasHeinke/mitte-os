import { Text } from 'react-native'
import type { TextProps } from 'react-native'

import { colors, type } from '@/theme/tokens'

type Props = TextProps & { variant?: keyof typeof type; muted?: boolean; color?: string }

export function T({ variant = 'body', muted, color, style, ...props }: Props) {
  return <Text {...props} style={[type[variant], { color: color ?? (muted ? colors.textMuted : colors.text) }, style]} />
}
