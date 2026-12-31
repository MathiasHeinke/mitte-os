import { currentRoute } from '@/domain/routes'

/** Links into the installed app may still carry the previous German addresses. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const inside = path.replace(/^[a-z-]+:\/\/\/?/, '').replace(/^\//, '').replace(/^os\//, '')
  const route = currentRoute(inside)
  return route === null ? path : `/${route}`
}
