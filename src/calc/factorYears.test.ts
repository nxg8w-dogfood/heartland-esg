import { describe, expect, it } from 'vitest'
import { factors } from '../data/factors'
import { municipalityGridFamily } from '../data/municipalityGridFactors'
import { findFactor } from './findFactor'
import { gridChoiceOn, type Location } from './scope2'
import { defaultLocation } from '../scope2/defaultLocation'
import { addedFactorId, familyYears, withAddedYears, type AddedFactorYear } from './factorYears'

const aarhus = municipalityGridFamily('751')
const year = (over: Partial<AddedFactorYear> = {}): AddedFactorYear => ({
  id: 'a1', family: aarhus, year: 2026, value: 0.0712, source: 'Elmiks årsdeklaration 2026', ...over,
})

describe('a year added to a family by hand', () => {
  it('joins the family as that year, in the family unit', () => {
    const out = withAddedYears(factors, [year()])
    const f = out.find((x) => x.id === addedFactorId(aarhus, 2026))!
    expect(f).toMatchObject({ value: 0.0712, family: aarhus, validFrom: '2026-01-01', validTo: '2026-12-31' })
    expect(f.unit).toBe(factors.find((x) => x.family === aarhus)!.unit)
    expect(f.source).toBe('Elmiks årsdeklaration 2026')
    expect(f.reference).toContain('Elmiks årsdeklaration 2026')
  })

  it('is the factor a line in that year finds', () => {
    const out = withAddedYears(factors, [year()])
    const any = out.find((f) => f.family === aarhus)!
    expect(findFactor(out, any.id, '2026-03-01')?.value).toBe(0.0712)
    // The published years are untouched.
    expect(findFactor(out, any.id, '2025-03-01')?.value).toBe(factors.find((f) => f.family === aarhus && f.validFrom?.startsWith('2025'))?.value)
  })

  it('stops the carry-forward, because the year is now covered', () => {
    const loc: Location = { ...defaultLocation(), id: 'l1', municipalityCode: '751' }
    expect(gridChoiceOn(loc, factors, '2026-03-01')).toMatchObject({ family: aarhus, carried: true })
    expect(gridChoiceOn(loc, withAddedYears(factors, [year()]), '2026-03-01')).toMatchObject({ family: aarhus, carried: false })
  })

  it('sits in date order, so an older year is never the family fallback', () => {
    const out = withAddedYears(factors, [year({ id: 'a2', year: 2019, value: 0.2 }), year()])
    const members = out.filter((f) => f.family === aarhus)
    expect(members.map((f) => f.validFrom)).toEqual([...members.map((f) => f.validFrom)].sort())
    expect(members.at(-1)!.validFrom).toBe('2026-01-01')
  })

  it('never replaces a year the table already publishes', () => {
    const published = factors.find((f) => f.family === aarhus && f.validFrom?.startsWith('2025'))!
    const out = withAddedYears(factors, [year({ year: 2025, value: 9 })])
    expect(out.filter((f) => f.family === aarhus && f.validFrom === published.validFrom)).toHaveLength(1)
    expect(findFactor(out, published.id, '2025-06-01')?.value).toBe(published.value)
  })

  it('ignores a family that does not exist', () => {
    expect(withAddedYears(factors, [year({ family: 'ikke-en-familie' })])).toHaveLength(factors.length)
  })

  it('lists the years a family has, so the form can say which are missing', () => {
    expect(familyYears(factors, aarhus)).toContain(2025)
    expect(familyYears(factors, aarhus)).not.toContain(2026)
    expect(familyYears(withAddedYears(factors, [year()]), aarhus)).toContain(2026)
  })
})
