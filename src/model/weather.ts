import type { Hour } from './drying.ts'
import type { Spot } from './spots.ts'

/**
 * Modèles par ordre de préférence, fusionnés heure par heure :
 * MeteoSwiss ICON-CH1 (1 km, ~33 h) → ICON-CH2 (2 km, ~5 j) → best_match (au-delà).
 */
const MODELS = ['meteoswiss_icon_ch1', 'meteoswiss_icon_ch2', 'best_match'] as const

/**
 * Pluie prévue = moyenne des modèles fins disponibles à cette heure.
 * Comparé aux pluviomètres MeteoSwiss (Pully, Aigle, 15 oct.–30 nov. 2026, 1100 h) :
 *   ICON-CH1 seul : CSI 0,62 (Pully), cumul 155 / 202 mm mesurés
 *   moyenne CH1 + CH2 + ICON-D2 + AROME : CSI 0,71, cumul 197 / 202 mm  ← retenu
 * (CSI = heures de pluie bien prévues / (bien prévues + ratées + fausses alertes)).
 */
export const BLEND = ['meteoswiss_icon_ch1', 'meteoswiss_icon_ch2', 'icon_d2', 'arome_france_hd'] as const
/** Modèles de la moyenne absents de la requête principale : demandés à part, pluie seulement. */
const EXTRA = ['icon_d2', 'arome_france_hd'] as const
const VARS = [
  'precipitation',
  'precipitation_probability',
  'snowfall',
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'wind_speed_10m',
  'wind_direction_10m',
  'shortwave_radiation',
  'cloud_cover',
] as const

export const PAST_DAYS = 5
export const FORECAST_DAYS = 7

export function forecastUrl(spots: readonly Spot[]): string {
  const q = new URLSearchParams({
    latitude: spots.map((s) => s.lat).join(','),
    longitude: spots.map((s) => s.lon).join(','),
    timezone: 'Europe/Zurich',
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
    hourly: [...VARS, 'is_day'].join(','),
    models: MODELS.join(','),
  })
  return `https://api.open-meteo.com/v1/forecast?${q}`
}

type Series = Record<string, (number | null)[] | string[] | undefined>
interface Location {
  hourly: Series & { time: string[] }
}

/** Réponse brute → heures par spot (même ordre que `spots`). */
export function parseForecast(raw: unknown, count: number): Hour[][] {
  const locations = (Array.isArray(raw) ? raw : [raw]) as Location[]
  if (locations.length !== count) throw new Error('Réponse météo inattendue')
  return locations.map(parseLocation)
}

function parseLocation(loc: Location): Hour[] {
  const h = loc.hourly
  const num = (name: string, i: number): number | null => {
    const v = (h[name] as (number | null)[] | undefined)?.[i]
    return typeof v === 'number' ? v : null
  }
  const hours: Hour[] = []
  h.time.forEach((time, i) => {
    // Premier modèle qui a des données complètes pour cette heure.
    const model = MODELS.find((m) => num(`precipitation_${m}`, i) !== null && num(`temperature_2m_${m}`, i) !== null)
    if (!model) return
    const v = (name: (typeof VARS)[number]) => num(`${name}_${model}`, i) ?? num(`${name}_best_match`, i)
    const isDay = num(`is_day_${model}`, i) ?? num('is_day', i) ?? num('is_day_best_match', i)
    const blend = BLEND.map((m) => num(`precipitation_${m}`, i)).filter((x): x is number => x !== null)
    hours.push({
      time,
      precip: blend.length ? Math.round((blend.reduce((a, b) => a + b, 0) / blend.length) * 100) / 100 : (v('precipitation') ?? 0),
      prob: v('precipitation_probability'),
      snow: v('snowfall') ?? 0,
      temp: v('temperature_2m') ?? 10,
      rh: v('relative_humidity_2m') ?? 80,
      dewPoint: v('dew_point_2m') ?? 5,
      wind: v('wind_speed_10m') ?? 0,
      windDir: v('wind_direction_10m') ?? 0,
      sw: v('shortwave_radiation') ?? 0,
      cloud: v('cloud_cover') ?? 100,
      isDay: isDay === 1,
    })
  })
  return hours
}

export function extraUrl(spots: readonly Spot[]): string {
  return forecastUrl(spots)
    .replace(/hourly=[^&]*/, 'hourly=precipitation')
    .replace(/models=[^&]*/, `models=${EXTRA.join('%2C')}`)
}

/** Ajoute la pluie des modèles EXTRA dans la réponse principale (même grille horaire). */
export function mergeExtra(main: unknown, extra: unknown): unknown {
  const a = (Array.isArray(main) ? main : [main]) as Location[]
  const b = (Array.isArray(extra) ? extra : [extra]) as Location[]
  a.forEach((loc, k) => {
    const e = b[k]?.hourly
    if (!e) return
    const at = new Map(e.time.map((t, i) => [t, i]))
    for (const m of EXTRA) {
      const src = e[`precipitation_${m}`] as (number | null)[] | undefined
      if (src) loc.hourly[`precipitation_${m}`] = loc.hourly.time.map((t) => src[at.get(t) ?? -1] ?? null)
    }
  })
  return main
}

export async function fetchForecast(spots: readonly Spot[]): Promise<unknown> {
  const [res, extra] = await Promise.all([fetch(forecastUrl(spots)), fetch(extraUrl(spots)).catch(() => null)])
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`)
  const main: unknown = await res.json()
  // La moyenne reste possible sans les modèles en plus (CH1 + CH2) : leur échec n'est pas bloquant.
  if (extra?.ok) mergeExtra(main, await extra.json().catch(() => null))
  return main
}
