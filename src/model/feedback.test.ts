import { describe, expect, it } from 'vitest'
import { learn, parseFactors, type Report } from './feedback.ts'

describe('réglage de séchage commun', () => {
  const stamp = '2026-12-23T18:00'
  const r: Report = { at: stamp, spot: 'bowl', said: 'dry', predicted: 'ride' }

  it('un constat qui contredit le modèle ajuste ce spot seulement', () => {
    expect(learn({ leysin: 0.8 }, r, undefined, stamp)).toEqual({ leysin: 0.8, bowl: 1.2 })
    expect(learn({}, { ...r, said: 'wet', predicted: 'dry' }, undefined, stamp)).toEqual({ bowl: 0.8 })
  })

  it('un seul ajustement par spot toutes les 6 h', () => {
    const previous = (at: string) => ({ spot: 'bowl', said: 'dry' as const, at })
    expect(learn({ bowl: 1.2 }, r, previous('2026-12-23T14:00'), stamp)).toEqual({ bowl: 1.2 })
    expect(learn({ bowl: 1.2 }, r, previous('2026-12-23T11:00'), stamp).bowl).toBeCloseTo(1.44)
  })

  it('reste dans les bornes et ignore les valeurs invalides', () => {
    expect(learn({ bowl: 2 }, r, undefined, stamp)).toEqual({ bowl: 2 })
    expect(parseFactors({ bowl: 1.2, leysin: 9, jouxtens: 'x' })).toEqual({ bowl: 1.2 })
    expect(parseFactors(null)).toEqual({})
  })
})
