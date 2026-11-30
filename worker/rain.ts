/**
 * GET /rain : pluie mesurée des 8 derniers jours aux pluviomètres MeteoSwiss (heures UTC, fin d'intervalle).
 * Mise en cache 10 min au bord du réseau Cloudflare : ni écriture KV, ni requête MeteoSwiss à chaque ouverture.
 */
import { STATIONS, hourlyFromTenMinutes, mergeSeries, readColumn, type RainSeries, type StationId } from '../src/model/rain.ts'

const BASE = 'https://data.geo.admin.ch/'
const DAYS = 8
/** ~25 Ko de fin de fichier ≈ 8–9 jours de lignes horaires. */
const TAIL_BYTES = 26_000

async function text(url: string, range?: string): Promise<string> {
  const res = await fetch(url, range ? { headers: { Range: range } } : {})
  if (!res.ok) throw new Error(`MeteoSwiss ${res.status}`)
  return res.text()
}

async function station(id: StationId): Promise<RainSeries> {
  const p = BASE + STATIONS[id].path
  const [hNow, tNow] = await Promise.all([text(`${p}_h_now.csv`), text(`${p}_t_now.csv`)])
  const header = hNow.split('\n')[0] ?? ''
  // Fin du fichier « recent » : la première ligne est coupée, d'où l'en-tête de h_now (mêmes colonnes).
  const recent = await text(`${p}_h_recent.csv`, `bytes=-${TAIL_BYTES}`).catch(() => '')
  const hourly = [...readColumn(`${header}\n${recent.split('\n').slice(1).join('\n')}`, 'rre150h0'), ...readColumn(hNow, 'rre150h0')]
  return mergeSeries(hourly, hourlyFromTenMinutes(readColumn(tNow, 'rre150z0')), DAYS)
}

export async function measuredRain(): Promise<Partial<Record<StationId, RainSeries>>> {
  const ids = Object.keys(STATIONS) as StationId[]
  const all = await Promise.all(ids.map((id) => station(id).catch(() => null)))
  return Object.fromEntries(ids.flatMap((id, k) => (all[k] ? [[id, all[k]]] : [])))
}

interface EdgeCache {
  match(req: Request): Promise<Response | undefined>
  put(req: Request, res: Response): Promise<void>
}

export async function handleRain(cors: { [k: string]: string }): Promise<Response> {
  const cache = (globalThis as unknown as { caches?: { default: EdgeCache } }).caches?.default
  const key = new Request('https://cache.spot-checker/rain/v1')
  let body = cache ? await (await cache.match(key))?.text() : undefined
  if (!body) {
    body = JSON.stringify(await measuredRain())
    if (cache) await cache.put(key, new Response(body, { headers: { 'Cache-Control': 'public, max-age=600' } }))
  }
  return new Response(body, { headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } })
}
