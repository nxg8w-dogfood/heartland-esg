import { describe, expect, it } from 'vitest'
import { noCoverage, ppaCoverage, type Ppa } from './ppa'

const year2026 = { start: '2026-01-01', end: '2026-12-31' }

const ppa = (over: Partial<Ppa> = {}): Ppa => ({
  id: 'ppa-1', locationId: 'loc-1', name: 'Vindpark Kriegers Flak',
  from: '2026-01-01', to: '2026-12-31', coveredKWh: 400_000, factorValue: 0,
  reference: 'PPA-kontrakt, annullerede certifikater', ...over,
})

describe('ppaCoverage', () => {
  it('covers the contracted share and leaves the rest to the residual mix', () => {
    // 400 of 600 MWh: the other 200 must not come out at zero.
    const c = ppaCoverage([ppa()], year2026, 600_000)
    expect(c).toMatchObject({ coveredKWh: 400_000, factorValue: 0, capped: false })
    expect(c.share).toBeCloseTo(2 / 3, 10)
  })

  it('caps at everything when more is contracted than consumed', () => {
    const c = ppaCoverage([ppa({ coveredKWh: 900_000 })], year2026, 600_000)
    expect(c).toMatchObject({ share: 1, coveredKWh: 600_000, capped: true })
  })

  it('counts only the part of an agreement that falls inside the period', () => {
    // Half a year of a 400 MWh agreement is 200 MWh, pro rata by days.
    const half = ppa({ from: '2026-07-01', to: '2027-06-30' })
    const c = ppaCoverage([half], year2026, 600_000)
    expect(c.coveredKWh).toBeGreaterThan(195_000)
    expect(c.coveredKWh).toBeLessThan(205_000)
  })

  it('blends two agreements by what each covers', () => {
    const wind = ppa({ id: 'a', coveredKWh: 300_000, factorValue: 0 })
    const other = ppa({ id: 'b', coveredKWh: 100_000, factorValue: 0.04 })
    const c = ppaCoverage([wind, other], year2026, 800_000)
    // (300 × 0 + 100 × 0,04) ÷ 400
    expect(c.factorValue).toBeCloseTo(0.01, 10)
    expect(c.coveredKWh).toBe(400_000)
    // Most covering first, so the page lists the agreement that matters most at the top.
    expect(c.ppas.map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('waits rather than guessing when an agreement has no factor', () => {
    expect(ppaCoverage([ppa({ factorValue: null })], year2026, 600_000).factorValue).toBeNull()
  })

  it('ignores an agreement outside the period, with no quantity, or with a reversed period', () => {
    expect(ppaCoverage([ppa({ from: '2024-01-01', to: '2024-12-31' })], year2026, 600_000)).toEqual(noCoverage)
    expect(ppaCoverage([ppa({ coveredKWh: null })], year2026, 600_000)).toEqual(noCoverage)
    expect(ppaCoverage([ppa({ coveredKWh: -5 })], year2026, 600_000)).toEqual(noCoverage)
    expect(ppaCoverage([ppa({ from: '2026-12-31', to: '2026-01-01' })], year2026, 600_000)).toEqual(noCoverage)
  })

  it('covers nothing when the location used no electricity', () => {
    expect(ppaCoverage([ppa()], year2026, 0)).toEqual(noCoverage)
  })
})
