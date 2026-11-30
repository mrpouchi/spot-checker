/** Pluie mesurée (pluviomètres MeteoSwiss via le Worker), gardée en cache pour l'ouverture hors ligne. */
import type { RainSeries, StationId } from '../model/rain.ts'
import { PUSH_API } from './push.ts'

export type MeasuredRain = Partial<Record<StationId, RainSeries>>
const KEY = 'vidy:rain:v1'

export function readRain(): MeasuredRain | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as MeasuredRain | null
  } catch {
    return null
  }
}

export async function fetchRain(): Promise<MeasuredRain> {
  const res = await fetch(`${PUSH_API}/rain`)
  if (!res.ok) throw new Error(`serveur ${res.status}`)
  const rain = (await res.json()) as MeasuredRain
  try {
    localStorage.setItem(KEY, JSON.stringify(rain))
  } catch {
    /* stockage plein ou navigation privée */
  }
  return rain
}
