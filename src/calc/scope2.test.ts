import { describe, expect, it } from 'vitest'
import { factors, type Factor } from '../data/factors'
import { scope2Line, scope2Summary, type Location, type Scope2Line } from './scope2'

const year2025 = { start: '2025-01-01', end: '2025-12-31' }
const year2026 = { start: '2026-01-01', end: '2026-12-31' }

const location = (overrides: Partial<Location> = {}): Location => ({
  id: 'hq',
  name: 'Hovedkontor',
  gridFamily: 'el-dk-location',
  marketInstrument: 'residualmiks',
  heatingFactorId: 'f-s2-fjernvarme-beis',
  ...overrides,
})

const line = (overrides: Partial<Scope2Line> = {}): Scope2Line => ({
  id: '1',
  locationId: 'hq',
  kind: 'electricity',
  date: '2025-03-01',
  kWh: 100_000,
  ...overrides,
})

/** The factor table with values entered for factors that are blank by design. */
const withValues = (values: Record<string, number>): Factor[] =>
  factors.map((f) => (f.id in values ? { ...f, value: values[f.id] } : f))

describe('a power purchase agreement (market-based only)', () => {
  const year2025 = { start: '2025-01-01', end: '2025-12-31' }
  const residual = withValues({ 'f-s2-el-residual-2025': 0.34807 })
  const cover = (share: number, factorValue: number | null = 0) =>
    ({ share, coveredKWh: 100_000 * share, factorValue, ppas: [], capped: false })

  it('leaves location-based alone — that reports the physical grid', () => {
    const without = scope2Line(line(), location(), residual, year2025)
    const with2of3 = scope2Line(line(), location(), residual, year2025, cover(2 / 3))
    expect(with2of3.locationT).toBeCloseTo(without.locationT, 10)
  })

  it('charges the uncovered share to the residual mix, not zero', () => {
    // 100 MWh, two thirds covered at 0: the other third still carries 0,34807.
    const r = scope2Line(line(), location(), residual, year2025, cover(2 / 3))
    expect(r.ppaKWh).toBeCloseTo(66_666.67, 1)
    expect(r.ppaT).toBe(0)
    expect(r.marketT).toBeCloseTo((100_000 / 3) * 0.34807 / 1000, 8)
    // The reported factor is the blend over the whole line, so the column still adds up.
    expect(r.marketValue).toBeCloseTo(0.34807 / 3, 8)
  })

  it('zeroes market-based only when the agreement covers everything', () => {
    const r = scope2Line(line(), location(), residual, year2025, cover(1))
    expect(r.marketT).toBe(0)
    expect(r.marketValue).toBe(0)
  })

  it('uses the agreement\'s own factor when it is not zero', () => {
    const r = scope2Line(line(), location(), residual, year2025, cover(1, 0.04))
    expect(r.marketT).toBeCloseTo(100_000 * 0.04 / 1000, 8)
  })

  it('waits instead of counting when the agreement has no factor', () => {
    const r = scope2Line(line(), location(), residual, year2025, cover(0.5, null))
    expect(r.marketValue).toBeNull()
    expect(r.pendingMarket).toBe(true)
    expect(r.marketT).toBe(0)
  })
})

// Expected values were checked against the original app's own calculation.
describe('electricity, location-based', () => {
  it('uses the Danish grid mix for the line year', () => {
    expect(scope2Line(line(), location(), factors, year2025).locationT).toBeCloseTo(5.892, 10)
    const r2024 = scope2Line(line({ date: '2024-03-01' }), location(), factors, { start: '2024-01-01', end: '2024-12-31' })
    expect(r2024.locationT).toBeCloseTo(7.38, 10)
    expect(r2024.locationFactor?.id).toBe('f-s2-el-dk-2024')
  })

  it("falls back to the family's latest year for dates it doesn't cover", () => {
    const r = scope2Line(line({ date: '2036-02-01' }), location(), factors, { start: '2036-01-01', end: '2036-12-31' })
    expect(r.locationFactor?.id).toBe('f-s2-el-dk-2035')
  })

  it('lets a custom factor replace the location-based factor but not the market-based one', () => {
    const r = scope2Line(line({ customFactor: 0.1 }), location({ marketInstrument: 'ppa' }), factors, year2025)
    expect(r.locationT).toBeCloseTo(10, 10)
    expect(r.marketT).toBe(0)
  })
})

describe('electricity, market-based', () => {
  it('gives zero for PPA and guarantees of origin', () => {
    for (const marketInstrument of ['ppa', 'oprindelsesgaranti'] as const) {
      const r = scope2Line(line(), location({ marketInstrument }), factors, year2025)
      expect(r.marketT).toBe(0)
      expect(r.pendingMarket).toBe(false)
    }
  })

  it("uses Energinet's general declaration as the residual mix", () => {
    const r = scope2Line(line(), location(), factors, year2025)
    expect(r.marketValue).toBe(0.34807)
    expect(r.marketT).toBeCloseTo(34.807, 10)
    expect(r.marketFactor?.id).toBe('f-s2-el-residual-2025')
    for (const [year, value] of [[2022, 0.432], [2023, 0.499], [2024, 0.45]] as const) {
      const r = scope2Line(line({ date: `${year}-03-01` }), location(), factors, { start: `${year}-01-01`, end: `${year}-12-31` })
      expect(r.marketValue).toBe(value)
    }
  })

  it('is pending for residual mix until its value is entered, and never guesses it', () => {
    const r = scope2Line(line({ date: '2026-03-01' }), location(), factors, year2026)
    expect(r.marketValue).toBeNull()
    expect(r.marketT).toBe(0)
    expect(r.pendingMarket).toBe(true)
    // The location-based figure is still calculated.
    expect(r.locationT).toBeGreaterThan(0)
  })

  it('uses the residual mix once a value has been entered', () => {
    const r = scope2Line(line(), location(), withValues({ 'f-s2-el-residual-2025': 0.35 }), year2025)
    expect(r.marketT).toBeCloseTo(35, 10)
    expect(r.pendingMarket).toBe(false)
    expect(r.marketFactor?.id).toBe('f-s2-el-residual-2025')
  })

  it("uses each year's own residual mix, not another year's", () => {
    const only2025 = withValues({ 'f-s2-el-residual-2025': 0.4 })
    expect(scope2Line(line(), location(), only2025, year2025).marketT).toBeCloseTo(40, 10)
    expect(scope2Line(line({ date: '2026-03-01' }), location(), only2025, year2026).pendingMarket).toBe(true)
  })

  it('is not pending when there is nothing to multiply', () => {
    expect(scope2Line(line({ kWh: 0 }), location(), factors, year2025).pendingMarket).toBe(false)
  })
})

describe('district heating', () => {
  it('uses the BEIS fallback and counts the same in both totals', () => {
    const r = scope2Line(line({ kind: 'heating', kWh: 50_000 }), location(), factors, year2025)
    expect(r.locationT).toBeCloseTo(8.7645, 10)
    expect(r.marketT).toBe(r.locationT)
  })

  it('is pending with the local supplier factor until it is entered', () => {
    const r = scope2Line(line({ kind: 'heating' }), location({ heatingFactorId: 'f-s2-fjernvarme-lokal' }), factors, year2025)
    expect(r.locationValue).toBeNull()
    expect(r.pendingMarket).toBe(true)
  })

  it('uses the local supplier factor once entered', () => {
    const r = scope2Line(
      line({ kind: 'heating', kWh: 50_000 }),
      location({ heatingFactorId: 'f-s2-fjernvarme-lokal' }),
      withValues({ 'f-s2-fjernvarme-lokal': 0.08 }),
      year2025,
    )
    expect(r.locationT).toBeCloseTo(4, 10)
  })
})

describe('heating share of a building', () => {
  it("counts only our share of the building's metered heat", () => {
    const r = scope2Line(line({ kind: 'heating', kWh: 50_000 }), location({ heatingSharePercent: 60 }), factors, year2025)
    expect(r.buildingShare).toBe(0.6)
    expect(r.kWh).toBe(30_000)
    expect(r.locationT).toBeCloseTo(8.7645 * 0.6, 10)
    expect(r.marketT).toBe(r.locationT)
  })

  it('combines with the period share', () => {
    const r = scope2Line(
      line({ kind: 'heating', kWh: 50_000, date: '2025-07-01', dateTo: '2026-06-30' }),
      location({ heatingSharePercent: 50 }),
      factors,
      year2025,
    )
    expect(r.kWh).toBeCloseTo(50_000 * r.share * 0.5, 6)
  })

  it('does not touch electricity', () => {
    const r = scope2Line(line(), location({ heatingSharePercent: 60 }), factors, year2025)
    expect(r.buildingShare).toBe(1)
    expect(r.locationT).toBeCloseTo(5.892, 10)
  })

  it.each([undefined, null, -5, 120, Number.NaN])('counts all of it for a share of %s', (pct) => {
    const r = scope2Line(line({ kind: 'heating', kWh: 50_000 }), location({ heatingSharePercent: pct }), factors, year2025)
    expect(r.kWh).toBe(50_000)
  })

  it('carries through to the location and summary totals', () => {
    const s = scope2Summary([location({ heatingSharePercent: 25 })], [line({ kind: 'heating', kWh: 40_000 })], factors, year2025)
    expect(s.heatingKWh).toBe(10_000)
    expect(s.locations[0].heatingKWh).toBe(10_000)
  })
})

describe('invalid input', () => {
  it('flags a kWh that is not a number instead of counting it silently', () => {
    const r = scope2Line(line({ kWh: Number.NaN }), location(), factors, year2025)
    expect(r.invalid).toBe(true)
    expect(r.kWh).toBe(0)
    expect(r.warning).toBe('Mængden er ikke et gyldigt tal.')
  })

  it('flags a custom factor that is not a number', () => {
    expect(scope2Line(line({ customFactor: Number.POSITIVE_INFINITY }), location(), factors, year2025).invalid).toBe(true)
  })
})

describe('scope2Summary', () => {
  const hq = location()
  const store = location({ id: 'store', name: 'Butik', marketInstrument: 'ppa', heatingFactorId: 'f-s2-fjernvarme-lokal' })
  const lines: Scope2Line[] = [
    line({ id: 'a', locationId: 'hq', kWh: 100_000 }),
    line({ id: 'b', locationId: 'hq', kind: 'heating', kWh: 50_000 }),
    line({ id: 'c', locationId: 'store', kWh: 20_000 }),
    line({ id: 'd', locationId: 'store', kind: 'heating', kWh: 10_000 }),
    line({ id: 'e', locationId: 'hq', kWh: 999_999, date: '2023-05-01' }),
    line({ id: 'f', locationId: 'gone', kWh: 1_000 }),
  ]
  const s = scope2Summary([hq, store], lines, factors, year2025)

  it('adds up per location and across locations', () => {
    expect(s.electricityKWh).toBe(120_000)
    expect(s.heatingKWh).toBe(60_000)
    expect(s.electricityLocationT).toBeCloseTo(7.0704, 10)
    expect(s.electricityMarketT).toBeCloseTo(34.807, 10)
    expect(s.locationTotal).toBeCloseTo(7.0704 + 8.7645, 10)
    expect(s.marketTotal).toBeCloseTo(34.807 + 8.7645, 10)
    expect(s.locations.map((l) => l.location.id)).toEqual(['hq', 'store'])
  })

  it('reports the average grid factor', () => {
    expect(s.averageGridFactor).toBeCloseTo(0.05892, 10)
  })

  it('leaves out lines outside the period and lines for unknown locations', () => {
    const ids = s.locations.flatMap((l) => [...l.electricity, ...l.heating].map((r) => r.line.id))
    expect(ids.sort()).toEqual(['a', 'b', 'c', 'd'])
  })

  it('flags residual mix on electricity as pending market-based', () => {
    const later = scope2Summary([hq, store], lines.map((l) => ({ ...l, date: '2026-05-01' })), factors, year2026)
    expect(later.locations[0].pendingMarket).toBe(true)
    expect(later.locations[1].pendingMarket).toBe(false)
    expect(later.pendingMarket).toBe(true)
    expect(s.pendingMarket).toBe(false)
  })

  it('flags a heating factor without a value at location level too', () => {
    expect(s.locations[1].pendingHeating).toBe(true)
    expect(s.pendingHeating).toBe(true)
  })

  it('prorates a bill that crosses the period boundary', () => {
    // 62 days, 31 of them in 2025.
    const r = scope2Summary([hq], [line({ date: '2024-12-01', dateTo: '2025-01-31', kWh: 62_000 })], factors, year2025)
    expect(r.electricityKWh).toBeCloseTo(31_000, 10)
  })

  it('gives zeros with no locations', () => {
    expect(scope2Summary([], lines, factors, year2025)).toMatchObject({ locationTotal: 0, marketTotal: 0, electricityKWh: 0, averageGridFactor: 0, pendingMarket: false })
  })
})

describe('electricity bills spanning two grid-mix years', () => {
  const twoYears = { start: '2024-01-01', end: '2025-12-31' }
  // 1 Dec 2024 – 28 Feb 2025: 31 days at the 2024 mix, 59 at the 2025 mix.
  const bill = line({ date: '2024-12-01', dateTo: '2025-02-28', kWh: 9_000 })

  it('uses each year’s grid mix for its own days', () => {
    const r = scope2Line(bill, location({ marketInstrument: 'ppa' }), factors, twoYears)
    expect(r.locationT).toBeCloseTo((3_100 * 0.0738 + 5_900 * 0.05892) / 1000, 10)
    expect(r.locationParts.map((p) => [p.factor?.id, Math.round(p.kWh)])).toEqual([
      ['f-s2-el-dk-2024', 3_100],
      ['f-s2-el-dk-2025', 5_900],
    ])
    expect(r.locationFactor?.id).toBe('f-s2-el-dk-2025')
    expect(r.locationValue! * r.kWh / 1000).toBeCloseTo(r.locationT, 10)
  })

  it('counts only the part inside the period, at that part’s year', () => {
    const r = scope2Line(bill, location(), factors, year2025)
    expect(r.kWh).toBeCloseTo(5_900, 10)
    expect(r.locationT).toBeCloseTo((5_900 * 0.05892) / 1000, 10)
  })

  it('splits the market-based figure by residual-mix year too', () => {
    const r = scope2Line(bill, location(), factors, twoYears)
    expect(r.marketT).toBeCloseTo((3_100 * 0.45 + 5_900 * 0.34807) / 1000, 10)
    expect(r.marketParts.map((p) => p.factor?.id)).toEqual(['f-s2-el-residual-2024', 'f-s2-el-residual-2025'])
    expect(r.marketValue! * r.kWh / 1000).toBeCloseTo(r.marketT, 10)
  })

  it('is pending market-based when one of its years has no residual mix yet', () => {
    const r = scope2Line(line({ date: '2025-12-01', dateTo: '2026-02-28', kWh: 9_000 }), location(), factors, { start: '2025-01-01', end: '2026-12-31' })
    expect(r.pendingMarket).toBe(true)
    expect(r.marketT).toBe(0)
  })

  it('lets a custom factor cover the whole bill', () => {
    expect(scope2Line({ ...bill, customFactor: 0.1 }, location(), factors, twoYears).locationT).toBeCloseTo(0.9, 10)
  })
})
