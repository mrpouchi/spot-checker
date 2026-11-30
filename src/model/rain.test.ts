import { describe, expect, it } from 'vitest'
import type { Hour } from './drying.ts'
import { applyMeasured, hourlyFromTenMinutes, mergeSeries, readColumn, toZurich } from './rain.ts'
import { mergeExtra, parseForecast } from './weather.ts'

const HEAD = 'station_abbr;reference_timestamp;tre200h0;rre150h0'

describe('pluie mesurée MeteoSwiss', () => {
  it('lit la colonne, ignore les valeurs vides et la ligne coupée d’une fin de fichier', () => {
    const tail = 'Y;24.11.2026 23:00;5;0.3\nPUY;25.11.2026 06:00;5;0.6\nPUY;25.11.2026 07:00;5;\nPUY;25.11.2026 08:00;5;0.7'
    expect(readColumn(`${HEAD}\n${tail.split('\n').slice(1).join('\n')}`, 'rre150h0')).toEqual([
      ['2026-11-25T06:00', 0.6],
      ['2026-11-25T08:00', 0.7],
    ])
    expect(readColumn(`${HEAD}\nPUY;25.11.2026 06:00;5;0.6`, 'absente')).toEqual([])
  })

  it('10 min → heures complètes (06:10…07:00 = heure de 07:00), mesure réelle du 25.11 à Pully', () => {
    const t = (hm: string, v: number): [string, number] => [`2026-11-25T${hm}`, v]
    const rows = [t('06:10', 0.2), t('06:20', 0.2), t('06:30', 0.2), t('06:40', 0.2), t('06:50', 0.2), t('07:00', 0.1), t('07:10', 0.3)]
    expect(hourlyFromTenMinutes(rows)).toEqual({ '2026-11-25T07:00': 1.1 }) // = valeur horaire officielle ; 08:00 incomplète
  })

  it('fusion : l’horaire officiel prime, garde les N derniers jours', () => {
    const now = Date.parse('2026-11-30T12:00:00Z')
    const got = mergeSeries([['2026-11-30T10:00', 0.5], ['2026-11-20T10:00', 9]], { '2026-11-30T10:00': 0.4, '2026-11-30T11:00': 0.2 }, 8, now)
    expect(got).toEqual({ '2026-11-30T10:00': 0.5, '2026-11-30T11:00': 0.2 })
  })

  it('UTC → heure de Zurich, et remplace la pluie prévue des heures mesurées', () => {
    expect(toZurich({ '2026-11-30T07:00': 1 })).toEqual({ '2026-11-30T08:00': 1 })
    const h = (time: string, precip: number, snow = 0) => ({ time, precip, snow, prob: 30 }) as unknown as Hour
    const { hours, measured } = applyMeasured(
      [h('2026-11-30T08:00', 0.4, 0.2), h('2026-11-30T09:00', 0.05), h('2026-11-30T10:00', 0.3), h('2026-11-30T11:00', 0.3)],
      { '2026-11-30T08:00': 0, '2026-11-30T09:00': 0, '2026-11-30T10:00': 1.2 },
    )
    expect(measured).toBe(3)
    expect(hours[0]).toMatchObject({ precip: 0.09, snow: 0, prob: null }) // « 0 » = sous le palier : bruine plafonnée, pas de neige
    expect(hours[1]).toMatchObject({ precip: 0.05 }) // bruine prévue sous le palier : gardée telle quelle
    expect(hours[2]).toMatchObject({ precip: 1.2 }) // pluie mesurée : prise
    expect(hours[3]).toMatchObject({ precip: 0.3 }) // pas encore mesuré : prévision gardée
  })
})

describe('prévision : moyenne des modèles', () => {
  it('moyenne CH1, CH2, ICON-D2 et AROME quand ils sont là', () => {
    const series = (v: (number | null)[]) => v
    const main = {
      hourly: {
        time: ['2026-11-30T08:00', '2026-11-30T09:00'],
        precipitation_meteoswiss_icon_ch1: series([0, 1]),
        temperature_2m_meteoswiss_icon_ch1: series([5, 5]),
        precipitation_meteoswiss_icon_ch2: series([0.4, null]),
        is_day: series([1, 1]),
      },
    }
    const extra = { hourly: { time: ['2026-11-30T08:00', '2026-11-30T09:00'], precipitation_icon_d2: [0.8, 3], precipitation_arome_france_hd: [null, 2] } }
    const [hours] = parseForecast(mergeExtra(main, extra), 1)
    expect(hours!.map((h) => h.precip)).toEqual([0.4, 2]) // (0 + 0.4 + 0.8) / 3 ; (1 + 3 + 2) / 3
  })
})
