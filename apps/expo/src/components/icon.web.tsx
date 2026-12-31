import { colors } from '@/theme/tokens'

import { icons } from './icon-names'
import type { IconProps } from './icon-names'

/** Uses the sprite that the service already delivers for the web app. */
export function Icon({ name, size = 18, color = colors.text }: IconProps) {
  const icon = icons[name]
  return (
    <svg
      aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="icon"
    >
      {'path' in icon ? <path d={icon.path} /> : <use href={`/os/bildzeichen/hugeicons.svg#${icon.web}`} />}
    </svg>
  )
}
