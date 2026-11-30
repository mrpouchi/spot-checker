/**
 * Pluie MESURÉE (pluviomètres MeteoSwiss, open data) : remplace la prévision pour les heures passées.
 *
 * Fichiers CSV de data.geo.admin.ch (séparateur « ; »), horodatage en UTC = FIN de l'intervalle
 * (vérifié : le cumul horaire « 07:00 » = somme des valeurs 10 min de 06:10 à 07:00).
 *  - …_h_recent.csv : horaire jusqu'à hier (on n'en lit que la fin, par requête Range)
 *  - …_h_now.csv    : horaire d'aujourd'hui (~1 h de retard)
 *  - …_t_now.csv    : 10 min d'aujourd'hui (~10 min de retard) → complète la dernière heure
 */
import type { Hour } from './drying.ts'
import { zurichStamp } from './time.ts'

/** Station de référence de chaque spot (la plus proche qui mesure la pluie, données fiables). */
export const STATIONS = {
  puy: { name: 'Pully', path: 'ch.meteoschweiz.ogd-smn/puy/ogd-smn_puy' },
  aig: { name: 'Aigle', path: 'ch.meteoschweiz.ogd-smn/aig/ogd-smn_aig' },
} as const
export type StationId = keyof typeof STATIONS

/** Heure UTC 'YYYY-MM-DDTHH:00' (fin d'intervalle) → mm. */
export type RainSeries = Record<string, number>

/** '30.11.2026 07:00' → '2026-11-30T07:00' */
function stamp(s: string): string | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/.exec(s)
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}` : null
}

/**
 * Lit une colonne d'un CSV MeteoSwiss. `header` sert quand le texte est une fin de fichier
 * (requête Range) : la première ligne, coupée, est alors ignorée.
 */
export function readColumn(text: string, column: string, header?: string): Array<[string, number]> {
  const lines = text.split('\n').filter(Boolean)
  const head = (header ?? lines[0] ?? '').trim().split(';')
  const ix = head.indexOf(column)
  if (ix < 0) return []
  const out: Array<[string, number]> = []
  for (const line of lines.slice(1)) {
    const c = line.split(';')
    const t = stamp(c[1] ?? '')
    const raw = c[ix]?.trim()
    if (!t || raw === undefined || raw === '') continue
    const v = Number(raw)
    if (Number.isFinite(v) && v >= 0) out.push([t, v])
  }
  return out
}

/** Valeurs 10 min → heures complètes (les 6 valeurs présentes). */
export function hourlyFromTenMinutes(rows: Array<[string, number]>): RainSeries {
  const sums = new Map<string, { mm: number; n: number }>()
  for (const [t, v] of rows) {
    // 06:10…07:00 appartiennent à l'heure qui se termine à 07:00.
    const end = new Date(Date.parse(`${t}:00Z`) + 50 * 60_000)
    const key = `${end.toISOString().slice(0, 13)}:00`
    const s = sums.get(key) ?? { mm: 0, n: 0 }
    s.mm += v
    s.n += 1
    sums.set(key, s)
  }
  const out: RainSeries = {}
  for (const [k, s] of sums) if (s.n === 6) out[k] = Math.round(s.mm * 10) / 10
  return out
}

/** Fusion : horaire (recent + now) d'abord, puis heures complètes du 10 min ; garde les `days` derniers jours. */
export function mergeSeries(hourly: Array<[string, number]>, tenMin: RainSeries, days: number, now = Date.now()): RainSeries {
  const out: RainSeries = {}
  for (const [t, v] of hourly) out[t] = v
  for (const [t, v] of Object.entries(tenMin)) if (!(t in out)) out[t] = v
  const since = now - days * 86_400_000
  return Object.fromEntries(Object.entries(out).filter(([t]) => Date.parse(`${t}:00Z`) >= since).sort(([a], [b]) => a.localeCompare(b)))
}

/** Clés UTC → heures locales de Zurich, comme les heures Open-Meteo de l'app. */
export function toZurich(series: RainSeries): RainSeries {
  const out: RainSeries = {}
  for (const [t, v] of Object.entries(series)) out[zurichStamp(new Date(`${t}:00Z`))] = v
  return out
}

/**
 * Le pluviomètre compte par paliers de 0,1 mm : « 0 » veut dire « moins de 0,1 mm dans l'heure ».
 * Une bruine fine (ex. 29.11 au soir à Vidy) passe dessous tout en mouillant le béton.
 */
export const GAUGE_STEP = 0.1
/** Plafond d’une bruine non comptée (juste sous le palier). */
const GAUGE_BELOW = 0.09

/**
 * Remplace la pluie prévue par la pluie mesurée pour les heures écoulées.
 * Mesure > 0 : on la prend. Mesure 0 : la bruine prévue est gardée, plafonnée sous le palier
 * du pluviomètre (une vraie averse aurait été comptée), et pas de neige (rien de mesurable n'est tombé).
 */
export function applyMeasured(hours: readonly Hour[], measured: RainSeries | undefined): { hours: Hour[]; measured: number } {
  if (!measured) return { hours: [...hours], measured: 0 }
  let n = 0
  const out = hours.map((h) => {
    const v = measured[h.time]
    if (v === undefined) return h
    n++
    if (v > 0) return { ...h, precip: v, prob: null }
    return { ...h, precip: Math.min(h.precip, GAUGE_BELOW), snow: 0, prob: null }
  })
  return { hours: out, measured: n }
}

/** Heures d'un spot avec la pluie mesurée à sa station (heures passées). */
export function withMeasuredRain(
  spot: { station: StationId },
  hours: readonly Hour[],
  rain: Partial<Record<StationId, RainSeries>> | null | undefined,
): Hour[] {
  const series = rain?.[spot.station]
  return applyMeasured(hours, series ? toZurich(series) : undefined).hours
}
