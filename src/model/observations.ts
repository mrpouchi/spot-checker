/**
 * Constats sur place (« Sec » / « Mouillé ») : la réalité prime sur le modèle.
 * Le dernier constat récent d'un spot remet l'eau simulée à l'état constaté, puis le modèle repart de là.
 */
import type { Said } from './feedback.ts'

export interface Observation {
  spot: string
  said: Said
  at: string // 'YYYY-MM-DDTHH:MM' heure de Zurich
}

/** Au-delà, le constat est trop vieux : le modèle reprend seul la main. */
export const OBS_HOURS = 6

const minutes = (stamp: string) => Date.parse(`${stamp}:00Z`) / 60_000

/** Dernier constat de chaque spot, s'il date de moins de OBS_HOURS (et pas du futur). */
export function latestObservations(all: readonly Observation[], stamp: string): Record<string, Observation> {
  const now = minutes(stamp.slice(0, 16))
  const out: Record<string, Observation> = {}
  for (const o of all) {
    const age = now - minutes(o.at)
    if (!(age >= -5 && age <= OBS_HOURS * 60)) continue
    const cur = out[o.spot]
    if (!cur || o.at > cur.at) out[o.spot] = o
  }
  return out
}

export function isObservation(v: unknown): v is Observation {
  if (!v || typeof v !== 'object') return false
  const o = v as { [k: string]: unknown }
  return (
    typeof o.spot === 'string' &&
    (o.said === 'dry' || o.said === 'wet') &&
    typeof o.at === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(o.at)
  )
}
