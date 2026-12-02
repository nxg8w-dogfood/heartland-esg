import { describe, expect, it } from 'vitest'
import { postingRules } from '../data/scope3Rules'
import { ACCOUNT_VERSION, emptyAccount, parseAccount, type AccountData } from './account'

const sample = (): AccountData => {
  const a = emptyAccount()
  const loc = a.locations[0]
  return {
    ...a,
    vehicles: [{ id: 'car', plate: 'AB12345', make: 'Skoda', model: 'Octavia', fuel: 'diesel' as const, kmPerLitre: 22.7, testNorm: 'WLTP' as const, source: 'lookup' as const, fetchedAt: '2026-11-10T09:00:00.000Z' }],
    scope1Lines: [
      { id: 's1', group: 's1-diesel' as const, date: '2025-03-01', quantity: 100 },
      { id: 's1km', group: 's1-diesel' as const, date: '2025-04-01', quantity: null, vehicleId: 'car', distanceKm: 1200 },
    ],
    scope2Lines: [{ id: 'e1', locationId: loc.id, kind: 'electricity' as const, date: '2025-03-01', kWh: 1000 }],
    cat5Lines: [{ id: 'w1', group: 'k5-papir-gen', date: '2025-03-01', dateTo: '2025-03-31', quantity: 0.08, locationId: loc.id }],
    cat6Lines: [{ id: 'h1', group: 'k6-hotel', factorId: 'f-hotel-de', date: '2025-03-01', quantity: 2 }],
    factorSources: { 'f-s2-el-residual-2025': { kind: 'publication', publicationId: 'energinet-generel-eldeklaration-2025' } },
  }
}

describe('parseAccount', () => {
  it('round-trips an account through JSON unchanged', () => {
    const a = sample()
    const r = parseAccount(JSON.parse(JSON.stringify(a)))
    expect(r).toEqual({ ok: true, account: a, dropped: 0, notes: [] })
  })

  it('reads a holding saved before the investment amount existed as having none', () => {
    const holding = { id: 'i1', date: '2025-07-31', company: 'Delejet ApS', ownershipPct: 40, accountingMethod: 'Ass.', climateMethod: '', dataSource: '', basis: 'Revenue', totalKgCO2e: null, revenueDKK: 1_000_000, revenueLocal: null, localCurrency: 'DKK', rateLocalToDKK: null, factorKgPerEUR: null, factorSource: '', country: '' }
    const r = parseAccount({ ...sample(), investments: [holding, { ...holding, id: 'i2', investmentDKK: 'x' }, { ...holding, id: 'i3', investmentDKK: 2_500_000 }] })
    expect(r.ok && r.account.investments.map((i) => i.investmentDKK)).toEqual([null, null, 2_500_000])
  })

  it('keeps the dates a holding was owned, and drops one that is not a date', () => {
    const holding = { id: 'i1', date: '2025-07-31', company: 'Delejet ApS', ownershipPct: 40, accountingMethod: 'Ass.', climateMethod: '', dataSource: '', basis: 'Revenue', totalKgCO2e: null, revenueDKK: 1_000_000, revenueLocal: null, localCurrency: 'DKK', rateLocalToDKK: null, investmentDKK: null, factorKgPerEUR: null, factorSource: '', country: '', ownedFrom: '2025-02-01', ownedTo: '31.03.2025' }
    const r = parseAccount({ ...sample(), investments: [holding] })
    expect(r.ok && r.account.investments[0]).toMatchObject({ ownedFrom: '2025-02-01' })
    expect(r.ok && r.account.investments[0]).not.toHaveProperty('ownedTo')
  })

  it("keeps a location's heating share, and drops one outside 0-100 %", () => {
    const a = sample()
    const loc = a.locations[0]
    const ok = parseAccount({ ...a, locations: [{ ...loc, heatingSharePercent: 62.5 }] })
    expect(ok.ok && ok.account.locations[0].heatingSharePercent).toBe(62.5)
    for (const bad of [120, -1, '50']) {
      const r = parseAccount({ ...a, locations: [{ ...loc, heatingSharePercent: bad }] })
      expect(r.ok && r.account.locations[0].heatingSharePercent).toBeNull()
    }
  })

  it('rejects anything that is not an account, and other versions', () => {
    expect(parseAccount(null)).toMatchObject({ ok: false })
    expect(parseAccount([])).toMatchObject({ ok: false })
    expect(parseAccount({ ...sample(), version: ACCOUNT_VERSION + 1 })).toMatchObject({ ok: false, error: expect.stringContaining('Ukendt version') })
  })

  it('fills in missing sections with defaults', () => {
    const r = parseAccount({ version: ACCOUNT_VERSION })
    const lastYear = new Date().getFullYear() - 1
    expect(r.ok && r.account.periods).toEqual([{ id: expect.any(String), name: String(lastYear), start: `${lastYear}-01-01`, end: `${lastYear}-12-31` }])
    expect(r.ok && r.account.category3Params).toEqual({ gridLoss: 0.07, wttRatio: 0.2419 })
    expect(r.ok && r.account.scope1Lines).toEqual([])
  })

  it("keeps a waste line whose location is gone, without the address", () => {
    const a = sample()
    const r = parseAccount({ ...a, cat5Lines: [{ ...a.cat5Lines[0], locationId: 'gone' }] })
    expect(r.ok && r.account.cat5Lines).toEqual([{ id: 'w1', group: 'k5-papir-gen', date: '2025-03-01', dateTo: '2025-03-31', quantity: 0.08 }])
  })

  it('drops records the app could not use, and counts them', () => {
    const a = sample()
    const r = parseAccount({
      ...a,
      scope1Lines: [...a.scope1Lines, { id: 'x', group: 'nope', date: '2025-01-01', quantity: 1 }, { group: 's1-diesel' }, 'junk'],
      scope2Lines: [...a.scope2Lines, { id: 'y', locationId: 'gone', kind: 'heating', date: '2025-01-01', kWh: 1 }],
      factorSources: {
        'f-s2-el-residual-2025': { kind: 'publication', publicationId: 'energinet-generel-eldeklaration-2025' },
        'f-s1-diesel': { kind: 'publication', publicationId: 'energinet-generel-eldeklaration-2025' },
        'f-s2-fjernvarme-lokal': { kind: 'manual', value: 'x', source: '' },
        'f-nope': { kind: 'builtin' },
      },
    })
    expect(r.ok && r.account.scope1Lines.map((l) => l.id)).toEqual(['s1', 's1km'])
    expect(r.ok && r.account.scope2Lines.map((l) => l.id)).toEqual(['e1'])
    expect(r.ok && r.account.factorSources).toEqual({ 'f-s2-el-residual-2025': { kind: 'publication', publicationId: 'energinet-generel-eldeklaration-2025' } })
    expect(r.ok && r.dropped).toBe(7)
  })

  it('migrates a change written before ADR 0046 into an own rule in its place', () => {
    const a = emptyAccount()
    const e = (o: Record<string, unknown>) => ({ id: String(o.id), ruleId: 'R33', handling: 'include', factorId: null, moveTo: null, reason: 'x', editedOn: '2026-11-13', ...o })
    const r = parseAccount({ ...a, ledger: { ...a.ledger, ruleEdits: [
      e({ id: 'a' }), e({ id: 'b', handling: 'review' }), e({ id: 'c', ruleId: 'R34', handling: 'maybe' }), e({ id: 'g', ruleId: 'R37', handling: 'pending' }), e({ id: 'd', ruleId: 'R35', moveTo: 16 }), e({ id: 'f', ruleId: 'R36', reason: undefined }),
    ] } })
    // Same three survive validation as before; each now stands in its approved rule's place,
    // keeping the change's own record id so the save updates that row rather than adding one.
    expect(r.ok && r.account.ledger.disabledRules).toEqual([])
    expect(r.ok && r.account.ledger.ownRules.map((x) => [x.id, x.rowId, x.handling, x.reason]))
      .toEqual([['R33', 'b', 'include', 'x'], ['R37', 'g', 'exclude', 'x'], ['R36', 'f', 'include', '']])
    // The own rule stands where the approved one did, so nothing reclassifies.
    const r33 = postingRules.find((x) => x.id === 'R33')!
    expect(r.ok && r.account.ledger.ownRules[0]).toMatchObject({ searchWord: r33.searchWord, priority: r33.priority, appliesTo: r33.appliesTo })
  })

  it('reads an account saved before rule changes existed', () => {
    const a = emptyAccount()
    const old: Partial<typeof a.ledger> = { ...a.ledger }
    delete old.ownRules
    delete old.disabledRules
    const r = parseAccount({ ...a, ledger: old })
    expect(r.ok && r.account.ledger.ownRules).toEqual([])
    expect(r.ok && r.account.ledger.disabledRules).toEqual([])
  })

  it('drops manual ledger actions for postings that no longer exist', () => {
    const a = emptyAccount()
    const r = parseAccount({ ...a, ledger: { ...a.ledger, postings: [{ id: 'p1' }], manual: { p1: { postingId: 'p1', type: 'exclude' }, p9: { postingId: 'p9', type: 'exclude' } } } })
    expect(r.ok && Object.keys(r.account.ledger.manual)).toEqual(['p1'])
    expect(r.ok && r.dropped).toBe(1)
  })

  it('drops invalid and overlapping periods, and counts them', () => {
    const r = parseAccount({
      ...sample(),
      periods: [
        { id: 'p25', name: '2025', start: '2025-01-01', end: '2025-12-31' },
        { id: 'bad', name: 'Snart', start: 'soon', end: '2025-12-31' },
        { id: 'rev', name: 'Baglæns', start: '2026-12-31', end: '2026-01-01' },
        { id: 'ovl', name: 'Overlap', start: '2025-07-01', end: '2026-06-30' },
        { id: 'p24', name: '2024', start: '2024-01-01', end: '2024-12-31' },
        { name: 'Uden id', start: '2023-01-01', end: '2023-12-31' },
      ],
    })
    expect(r.ok && r.account.periods.map((p) => p.id)).toEqual(['p24', 'p25'])
    expect(r.ok && r.dropped).toBe(4)
  })

  it('falls back to the default period when none can be used', () => {
    const r = parseAccount({ ...sample(), periods: [{ id: 'bad', name: '', start: '2025-01-01', end: '2025-12-31' }] })
    expect(r.ok && r.account.periods).toHaveLength(1)
    expect(r.ok && r.account.periods[0].id).not.toBe('bad')
  })
})

describe('migrating the date range of version 2', () => {
  const v2 = (period: unknown) => {
    const old: Partial<AccountData> & Record<string, unknown> = { ...emptyAccount(), version: 2 as never, period }
    delete old.periods
    return JSON.parse(JSON.stringify(old))
  }

  it('makes the range the first period, named after it, and says so', () => {
    const r = parseAccount(v2({ start: '2025-07-01', end: '2026-06-30' }))
    expect(r.ok && r.account.version).toBe(ACCOUNT_VERSION)
    expect(r.ok && r.account.periods).toEqual([{ id: expect.any(String), name: '2025/26', start: '2025-07-01', end: '2026-06-30' }])
    expect(r.ok && r.notes.join(' ')).toContain('regnskabsperioden 2025/26')
  })

  it('names a calendar year by its year', () => {
    const r = parseAccount(v2({ start: '2024-01-01', end: '2024-12-31' }))
    expect(r.ok && r.account.periods.map((p) => p.name)).toEqual(['2024'])
  })

  it('uses the default period when the range is invalid', () => {
    const r = parseAccount(v2({ start: 'soon', end: '2025-12-31' }))
    expect(r.ok && r.account.periods).toHaveLength(1)
    expect(r.ok && r.notes.join(' ')).not.toContain('regnskabsperioden')
  })
})

describe('migrating version 1', () => {
  it('turns entered values into manual source choices and explains the residual-mix change', () => {
    const v1 = { ...emptyAccount(), version: 1, factorSources: undefined, enteredFactors: { 'f-s2-el-residual': 0.35, 'f-s2-fjernvarme-lokal': 0.08, 'f-s1-diesel': 9 } }
    const r = parseAccount(JSON.parse(JSON.stringify(v1)))
    expect(r.ok && r.account.version).toBe(ACCOUNT_VERSION)
    expect(r.ok && r.account.factorSources).toEqual({
      'f-s2-el-residual': { kind: 'manual', value: 0.35, source: 'Indtastet (fra en tidligere version)', date: '' },
      'f-s2-fjernvarme-lokal': { kind: 'manual', value: 0.08, source: 'Indtastet (fra en tidligere version)', date: '' },
    })
    expect(r.ok && r.dropped).toBe(1)
    expect(r.ok && r.notes[0]).toContain('til og med 2021')
  })

  it('keeps cars, and drops ones it can’t use', () => {
    const a = sample()
    const r = parseAccount({
      ...a,
      vehicles: [...a.vehicles, { id: 'ev', plate: 'JK56789', make: 'Tesla', fuel: 'el', kmPerLitre: null, source: 'lookup' }, { id: 'neg', plate: 'X1', make: 'Y', fuel: 'benzin', kmPerLitre: -3, source: 'manual' }],
    })
    expect(r.ok && r.account.vehicles.map((v) => v.id)).toEqual(['car'])
    expect(r.ok && r.dropped).toBe(2)
  })

  it('drops a line in km whose car is gone, and unlinks a line in litres', () => {
    const a = sample()
    const r = parseAccount({ ...a, vehicles: [], scope1Lines: [...a.scope1Lines, { id: 's1l', group: 's1-diesel', date: '2025-05-01', quantity: 40, vehicleId: 'car' }] })
    expect(r.ok && r.account.scope1Lines.map((l) => [l.id, l.vehicleId ?? null])).toEqual([['s1', null], ['s1l', null]])
    expect(r.ok && r.dropped).toBe(1)
  })

  it('loads accounts saved before cars existed', () => {
    const old: Partial<AccountData> = { ...sample() }
    delete old.vehicles
    old.scope1Lines = old.scope1Lines!.filter((l) => l.distanceKm == null)
    const r = parseAccount(JSON.parse(JSON.stringify(old)))
    expect(r.ok && r.account.vehicles).toEqual([])
    expect(r.ok && r.dropped).toBe(0)
  })
})
