import { sections } from './types.ts'
import type { DeltaSnapshot, Entry, Section, Snapshot, WorkspaceData } from './types.ts'

/**
 * Fills the bare ids of a delta from the previous snapshot. Returns null when
 * the delta does not fit, in which case the caller has to load everything.
 */
export function mergeSnapshot(previous: Snapshot | null, next: DeltaSnapshot): Snapshot | null {
  if (next.basis === undefined) return next as Snapshot
  if (!previous || previous.version !== next.basis || previous.profil.id !== next.profil.id) return null
  const data = { ...next.daten } as unknown as Record<Section, Entry[]>
  for (const section of sections) {
    const known = new Map((previous.daten[section] as Entry[]).map(entry => [entry.id, entry]))
    const merged: Entry[] = []
    for (const value of next.daten[section] as (Entry | string)[]) {
      if (typeof value !== 'string') {
        merged.push(value)
        continue
      }
      const entry = known.get(value)
      const key = `${section}/${value}`
      if (!entry || previous.fassungen[key] !== next.fassungen[key]) return null
      merged.push(entry)
    }
    data[section] = merged
  }
  return { ...next, daten: data as unknown as WorkspaceData }
}

export type OverlayState = 'sending' | 'confirmed' | 'failed'
/** A local change that is not part of the latest server snapshot yet. */
export type Overlay = { section: Section; value: Entry; revision: number; state: OverlayState; error?: string }

export function applyOverlays(data: WorkspaceData, overlays: Iterable<Overlay>): WorkspaceData {
  const result = { ...data } as unknown as Record<Section, Entry[]>
  let changed = false
  for (const { section, value } of overlays) {
    const list = result[section]
    const index = list.findIndex(entry => entry.id === value.id)
    // Messages are ordered by age, every other list starts with the newest entry.
    if (index >= 0) result[section] = list.with(index, value)
    else result[section] = section === 'nachrichten' ? [...list, value] : [value, ...list]
    changed = true
  }
  return changed ? (result as unknown as WorkspaceData) : data
}

/** Confirmed changes disappear as soon as the snapshot contains them. */
export function isCovered(overlay: Overlay, snapshot: Snapshot): boolean {
  return overlay.state === 'confirmed' &&
    (snapshot.fassungen[`${overlay.section}/${overlay.value.id}`] ?? 0) >= overlay.revision
}
