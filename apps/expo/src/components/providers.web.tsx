import { CSPProvider } from '@base-ui/react/csp-provider'
import type { ReactNode } from 'react'

/** The content security policy forbids inline styles, so Base UI must not add any. */
export const Providers = ({ children }: { children: ReactNode }) => <CSPProvider disableStyleElements>{children}</CSPProvider>
