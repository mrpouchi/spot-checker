import { describe, expect, it } from 'vitest'
import { isObservation, latestObservations } from './observations.ts'
import { observedLine } from './summary.ts'

describe('constats récents', () => {
  const now = '2026-11-30T17:30'
  it('garde le plus récent par spot, moins de 6 h, jamais du futur', () => {
    const got = latestObservations(
      [
        { spot: 'bowl', said: 'dry', at: '2026-11-30T15:00' },
        { spot: 'bowl', said: 'wet', at: '2026-11-30T17:23' },
        { spot: 'leysin', said: 'wet', at: '2026-11-30T09:00' }, // trop vieux
        { spot: 'jouxtens', said: 'dry', at: '2026-11-30T19:00' }, // futur
      ],
      now,
    )
    expect(got).toEqual({ bowl: { spot: 'bowl', said: 'wet', at: '2026-11-30T17:23' } })
  })

  it('validation et texte', () => {
    expect(isObservation({ spot: 'bowl', said: 'wet', at: '2026-11-30T17:23' })).toBe(true)
    expect(isObservation({ spot: 'bowl', said: 'meh', at: '2026-11-30T17:23' })).toBe(false)
    expect(observedLine({ spot: 'bowl', said: 'wet', at: '2026-11-30T09:05' })).toBe('Signalé mouillé sur place à 9h05')
  })
})
