import { CAL } from './calibration.ts'
import type { Level } from './drying.ts'
import { latestObservations, type Observation } from './observations.ts'

export type Said = 'dry' | 'wet'

export interface Report {
  at: string // 'YYYY-MM-DDTHH:MM' heure de Zurich
  spot: string // identifiant du spot
  said: Said
  predicted: Level
}

/** Vitesse de séchage apprise par spot, commune à tous (gardée par le Worker). Absent = 1. */
export type Factors = Record<string, number>

/** Ajuste la vitesse de séchage du spot selon ce qui a été constaté sur place. */
export function adjustFactor(factor: number, said: Said, predicted: Level): number {
  const f = CAL.feedback
  let m = 1
  if (said === 'dry' && predicted !== 'dry') m = f.up
  else if (said === 'wet' && predicted === 'dry') m = f.down
  else if (said === 'wet' && predicted === 'ride') m = f.soft
  return Math.min(f.max, Math.max(f.min, factor * m))
}

/**
 * Un seul ajustement par spot et par OBS_HOURS : plusieurs appuis (une personne qui insiste, ou plusieurs
 * riders au même moment) constatent la même chose et ne doivent pas faire dériver le modèle de tous.
 */
export function learn(factors: Factors, r: Report, previous: Observation | undefined, stamp: string): Factors {
  if (previous && latestObservations([previous], stamp)[r.spot]) return factors
  return { ...factors, [r.spot]: adjustFactor(factors[r.spot] ?? 1, r.said, r.predicted) }
}

export function parseFactors(value: unknown): Factors {
  if (!value || typeof value !== 'object') return {}
  const { min, max } = CAL.feedback
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] >= min && e[1] <= max))
}
