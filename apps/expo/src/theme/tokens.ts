import { Platform } from 'react-native'

/** Same palette as the web app (`apps/web/gestaltung.css`). */
export const colors = {
  sidebar: '#f4f1e9',
  background: '#faf7ef',
  card: '#fffefa',
  muted: '#f0ede6',
  field: '#e8e5dd',
  line: '#0000001a',
  text: '#191919',
  textMuted: '#606060',
  accent: '#216850',
  accentSoft: '#dfeae0',
  onAccent: '#ffffff',
  success: '#16754c',
  warning: '#aa4b13',
  badge: '#db2b26',
  overlay: '#00000059'
}

export const isWeb = Platform.OS === 'web'

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 }
export const radius = { sm: 8, md: 10, lg: 14, xl: 18, full: 999 }

/** Desktop browsers use the compact type of the web app, phones the system body size. */
export const type = {
  title: { fontSize: isWeb ? 24 : 26, lineHeight: isWeb ? 32 : 34, fontWeight: '600' },
  heading: { fontSize: isWeb ? 15 : 18, lineHeight: isWeb ? 22 : 25, fontWeight: '600' },
  label: { fontSize: isWeb ? 14 : 16, lineHeight: isWeb ? 20 : 22, fontWeight: '500' },
  body: { fontSize: isWeb ? 14 : 16, lineHeight: isWeb ? 22 : 23, fontWeight: '400' },
  small: { fontSize: isWeb ? 12.5 : 14, lineHeight: isWeb ? 18 : 19, fontWeight: '400' }
} as const

export const contentWidth = 760
export const touchTarget = isWeb ? 32 : 44
