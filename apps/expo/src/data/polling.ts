import { useEffect } from 'react'
import { AppState } from 'react-native'

import { renewSession } from './session'
import { getWorkspace, synchronize } from './workspace'

let lastActivity = Date.now()
let wake: (() => void) | null = null

/** Called for every touch. Someone who is active sees changes sooner. */
export function noteActivity() {
  const wasIdle = Date.now() - lastActivity > 30_000
  lastActivity = Date.now()
  if (wasIdle) wake?.()
  const workspace = getWorkspace()
  if (workspace.phase === 'ready') void renewSession(workspace.profile.id)
}

function pause(failures: number): number {
  if (failures) return Math.min(30_000, 2000 * 2 ** failures)
  const idle = Date.now() - lastActivity
  return idle < 30_000 ? 2000 : idle < 120_000 ? 10_000 : 30_000
}

/** Keeps the workspace current while the app is visible. */
export function usePolling() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let failures = 0
    async function run() {
      clearTimeout(timer)
      await synchronize()
      const workspace = getWorkspace()
      failures = workspace.phase === 'unreachable' || (workspace.phase === 'ready' && workspace.offline) ? failures + 1 : 0
      clearTimeout(timer)
      const polls = workspace.phase === 'ready' || workspace.phase === 'unreachable'
      if (!stopped && polls && AppState.currentState === 'active') timer = setTimeout(run, pause(failures))
    }
    wake = () => { void run() }
    void run()
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active') return clearTimeout(timer)
      lastActivity = Date.now()
      void run()
    })
    return () => {
      stopped = true
      wake = null
      clearTimeout(timer)
      subscription.remove()
    }
  }, [])
}
export const refreshNow = () => wake?.()
