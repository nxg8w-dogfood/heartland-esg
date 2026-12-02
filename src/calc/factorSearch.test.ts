import { describe, expect, it } from 'vitest'
import type { Factor } from '../data/factors'
import { emptyFactorFilter, factorFacets, factorsMatching, factorRegions, type FactorFilter, factorYear, factorsInRegion, fitsAmount, oneOfEachFamily, searchFactors } from './factorSearch'

const f = (name: string, source: string, region: string) => ({ name, source, region })
const list = [
  f('Rådgivning', 'Exiobase 3.8', 'Danmark'),
  f('Software', 'Exiobase 3.8', 'Irland'),
  f('Kantine', 'DEFRA 2025', 'UK/generisk'),
]
const names = (q: string) => searchFactors(list, q).map((x) => x.name)

describe('searchFactors', () => {
  it('returns all factors, in order, for an empty or blank query', () => {
    expect(names('')).toEqual(['Rådgivning', 'Software', 'Kantine'])
    expect(names('   ')).toEqual(['Rådgivning', 'Software', 'Kantine'])
  })

  it('matches the name, the source and the country', () => {
    expect(names('soft')).toEqual(['Software'])
    expect(names('defra')).toEqual(['Kantine'])
    expect(names('irland')).toEqual(['Software'])
  })

  it('needs every word to match, across fields', () => {
    expect(names('exiobase danmark')).toEqual(['Rådgivning'])
    expect(names('exiobase uk')).toEqual([])
  })

  it('ignores case and accents', () => {
    expect(names('RADGIVNING')).toEqual(['Rådgivning'])
    expect(names('rådgiv')).toEqual(['Rådgivning'])
  })

  it('finds nothing when no factor matches', () => {
    expect(names('beton')).toEqual([])
  })
})

describe('factorRegions', () => {
  it('lists each country or area once, alphabetically in Danish', () => {
    expect(factorRegions([...list, f('Hotel', 'DEFRA', 'Østrig'), f('Fly', 'DEFRA', 'Danmark'), f('X', '', '')])).toEqual(['Danmark', 'Irland', 'UK/generisk', 'Østrig'])
  })
})

describe('factorsInRegion', () => {
  const more = [...list, f('Bank', 'Exiobase 3.8', 'Danmark'), f('Bank', 'Exiobase 3.8', 'Sverige')]

  it("keeps one country's factors, by name", () => {
    expect(factorsInRegion(more, 'Danmark').map((x) => x.name)).toEqual(['Bank', 'Rådgivning'])
  })

  it('keeps all for no country, by name and then country', () => {
    expect(factorsInRegion(more, '').map((x) => `${x.name}, ${x.region}`)).toEqual(['Bank, Danmark', 'Bank, Sverige', 'Kantine, UK/generisk', 'Rådgivning, Danmark', 'Software, Irland'])
  })
})

describe('oneOfEachFamily, fitsAmount and factorYear', () => {
  const base = { scope: 'Scope 2', category: 'El', name: 'Dansk elmiks', region: 'Danmark', unit: 'kg CO2e/kWh', value: 0.1, source: 'Energistyrelsen', reference: '' } as const
  const grid = [2024, 2025, 2026].map((y) => ({ ...base, id: `el-${y}`, family: 'el', validFrom: `${y}-01-01` }))
  const exio = { ...base, id: 'obs', unit: 'kg CO2e/EUR', name: 'Other business services', source: 'EXIOBASE', method: 'spend' as const, priceYear: 2021 }
  const beis = { ...base, id: 'diesel', unit: 'kg CO2e/liter', source: 'BEIS GHG Conversion Factors 2025' }

  it('keeps one factor per family, the first', () => {
    expect(oneOfEachFamily<{ id: string; family?: string }>([...grid, exio]).map((f) => f.id)).toEqual(['el-2024', 'obs'])
  })

  it('tells money factors from others', () => {
    expect(fitsAmount(exio)).toBe(true)
    expect(fitsAmount({ unit: 'kg CO2e/GBP' })).toBe(true)
    expect(fitsAmount(beis)).toBe(false)
    expect(fitsAmount({ unit: 'kg CO2e/kWh' })).toBe(false)
  })

  it('gives the price year, a version\'s year, a source\'s year, or a family\'s span', () => {
    expect(factorYear(exio)).toBe('2021')
    expect(factorYear(beis)).toBe('2025')
    expect(factorYear(grid[1])).toBe('2025')
    expect(factorYear(grid[0], grid)).toBe('2024–2026')
    expect(factorYear({ ...base, id: 'x', source: 'Brugerangivet' })).toBeNull()
  })
})

describe('the search dropdowns', () => {
  const some: Factor[] = [
    { id: 'a', scope: 'Scope 3', category: 'Kat 1', name: 'Air transport services', region: 'Danmark', unit: 'kg CO2e/EUR', value: 0.4696, source: 'EXIOBASE, kg CO2e pr. EUR, faktorår 2021', reference: '', method: 'spend', priceYear: 2021 },
    { id: 'b', scope: 'Scope 3', category: 'Kat 1', name: 'Computer and Related Services', region: 'Danmark', unit: 'kg CO2e/EUR', value: 0.1086, source: 'EXIOBASE, kg CO2e pr. EUR, faktorår 2021', reference: '', method: 'spend', priceYear: 2021 },
    { id: 'c', scope: 'Scope 1', category: 'Mobil', name: 'Diesel', region: 'UK/generisk', unit: 'kg CO2e/liter', value: 2.57, source: 'BEIS GHG Conversion Factors 2025', reference: '', validFrom: '2025-01-01' },
  ]

  it('offers each source, unit and year once, newest year first', () => {
    const f = factorFacets(some)
    expect(f.sources).toEqual(['BEIS GHG Conversion Factors 2025', 'EXIOBASE, kg CO2e pr. EUR, faktorår 2021'])
    expect(f.units).toEqual(['kg CO2e/EUR', 'kg CO2e/liter'])
    expect(f.years).toEqual(['2025', '2021'])
  })

  it('narrows by each one, and by all of them together', () => {
    const ids = (f: Partial<FactorFilter>) => factorsMatching(some, { ...emptyFactorFilter, ...f }, some).map((x) => x.id)
    expect(ids({})).toEqual(['a', 'b', 'c'])
    expect(ids({ unit: 'kg CO2e/liter' })).toEqual(['c'])
    expect(ids({ year: '2021' })).toEqual(['a', 'b'])
    expect(ids({ source: 'BEIS GHG Conversion Factors 2025' })).toEqual(['c'])
    expect(ids({ year: '2021', unit: 'kg CO2e/liter' })).toEqual([])
  })
})
