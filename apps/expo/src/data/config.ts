import { Platform } from 'react-native'

const configured = process.env.EXPO_PUBLIC_MITTE_SERVER ?? 'https://mitte.de'

/** The web export always talks to the server that delivered it. */
export const serverOrigin = Platform.OS === 'web'
  ? (typeof window === 'undefined' ? '' : window.location.origin)
  : configured.replace(/\/$/, '')

export const attachmentUrl = (id: string) => `${serverOrigin}/api/bilder/${id}`
export const webUrl = (path: string) => `${serverOrigin}${path}`
