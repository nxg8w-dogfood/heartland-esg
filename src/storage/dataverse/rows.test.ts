import { describe, expect, it } from 'vitest'
import { newId } from '../../newId'
import { defaultPriceIndexSeries, noDeflation } from '../../calc/spend'
import { tables } from '../../dataverse/schema'
import { emptyAccount, parseAccount, type AccountData } from '../account'
import { GROUP_VERSION, type Company, type GroupData } from '../group'
import { diff, emptyRows, fromRows, GROUP_KEY, migrateLegacyPeriods, naturalKey, toRows, type Rows } from './rows'

// A company using every part of the app, in the order fromRows returns things.
function richAccount(): AccountData {
  const base = emptyAccount()
  const loc = { id: 'loc-1', name: 'Hovedkontor', gridFamily: 'el-dk1-location', municipalityCode: '751', marketInstrument: 'residualmiks' as const, heatingFactorId: 'f-s2-fjernvarme-beis' as const, heatingSharePercent: 62.5 }
  return {
    ...base,
    periods: [
      { id: 'per-24', name: '2024', start: '2024-01-01', end: '2024-12-31' },
      { id: 'per-25', name: '2025', start: '2025-01-01', end: '2025-12-31' },
    ],
    category3Params: { gridLoss: 0.07, wttRatio: 0.2419 },
    locations: [loc],
    vehicles: [
      { id: 'car-1', plate: 'AB12345', make: 'Skoda', model: 'Octavia', variant: '2.0 TDI', fuel: 'diesel', firstRegistration: '2022-03-14', kmPerLitre: 22.7, co2GPerKm: 117, testNorm: 'WLTP', source: 'lookup', fetchedAt: '2026-11-10T09:00:00.000Z' },
      { id: 'car-2', plate: 'CD23456', make: 'Toyota', model: 'Yaris', fuel: 'benzin', kmPerLitre: null, rangeKm: 650, source: 'manual' },
      { id: 'car-3', plate: 'GH45678', make: 'Kia', model: 'Niro', fuel: 'benzin', kmPerLitre: 17, pluginHybrid: true, fuelSharePercent: 40, whPerKm: 180, source: 'manual' },
    ],
    scope1Lines: [
      { id: 's1-a', group: 's1-diesel', date: '2025-02-01', quantity: 100, vehicleId: 'car-1' },
      { id: 's1-km', group: 's1-diesel', date: '2025-02-15', quantity: null, vehicleId: 'car-1', distanceKm: 12_000 },
      { id: 's1-b', group: 's1-naturgas', date: '2025-03-01', dateTo: '2025-03-31', quantity: 50, customFactor: 2.1, description: 'Kedel' },
    ],
    scope2Lines: [{ id: 's2-a', locationId: 'loc-1', kind: 'electricity', date: '2025-01-01', dateTo: '2025-12-31', kWh: 120_000, description: 'Årsforbrug' }],
    cat1Lines: [{ id: 'k1-a', group: 'k1-software', date: '2025-01-15', amount: 38_000, currency: 'EUR', factorId: 'f-exio-computer', description: 'Licenser' }],
    cat4Lines: [{ id: 'k4-a', group: 'k4-lastbil', date: '2025-04-01', quantity: 18_000 }],
    cat4SpendLines: [{ id: 'k4s-a', group: 'k4-kurer', date: '2025-05-01', amount: 12_500, currency: 'DKK' }],
    cat5Lines: [{ id: 'k5-a', group: 'k5-papir-gen', date: '2025-06-15', quantity: 3.2, locationId: 'loc-1' }],
    cat6Lines: [{ id: 'k6-a', group: 'k6-hotel', factorId: 'f-hotel-de', date: '2025-03-12', quantity: 4 }],
    surveys: [{ id: 'sv-a', label: 'Pendling 2025', date: '2025-03-01', employees: 40, responses: 31, workWeeksPerYear: 46, modes: { 'k7-el': { respondents: 9, distanceKm: 28, officeDaysPerWeek: 3.5, factorId: 'f-c-el-dk' } } }],
    investments: [{ id: 'inv-a', date: '2025-06-30', company: 'Selskab A/S', ownershipPct: 25, accountingMethod: 'Ass.', climateMethod: 'PCAF', dataSource: 'Årsrapport', basis: 'CO2e', totalKgCO2e: 400_000, revenueDKK: null, revenueLocal: null, localCurrency: 'DKK', rateLocalToDKK: null, investmentDKK: null, factorKgPerEUR: null, factorSource: '', country: 'Danmark' },
      { id: 'inv-b', date: '2025-07-31', company: 'Delejet ApS', ownershipPct: 40, accountingMethod: 'Other investments', climateMethod: 'Investment-specific method', dataSource: 'Koncernsystem, July 2025', basis: 'Revenue', totalKgCO2e: null, revenueDKK: 4_000_000, revenueLocal: null, localCurrency: 'DKK', rateLocalToDKK: null, investmentDKK: 1_500_000.25, factorId: 'f-exio-obs-dk', factorKgPerEUR: null, factorSource: '', country: '', organizationId: '401_464', businessArea: 'Apparel', ownedFrom: '2024-10-01', ownedTo: '2025-03-31' }],
    factorSources: {
      'f-s2-el-residual-2025': { kind: 'publication', publicationId: 'energinet-generel-eldeklaration-2025' },
      'f-s2-fjernvarme-lokal': { kind: 'manual', value: 0.08, source: 'HOFOR 2025', date: '2026-03-01' },
      'f-s2-el-dk-2026': { kind: 'api', providerId: 'energinet-eds', value: 0.06, fetchedAt: '2026-10-01T10:00:00Z', request: 'Declaration 2026' },
    },
    addedFactorYears: [{ id: 'fy-a', family: 'el-kommune-751-location', year: 2026, value: 0.0712, source: 'Elmiks årsdeklaration 2026' }],
    relevance: { ...base.relevance, 4: { relevant: true, reason: 'Fragt af varer' } },
    deflation: {
      ...noDeflation,
      active: true,
      seriesId: 'idx-dst-ppi',
      series: defaultPriceIndexSeries.map((s) => (s.id === 'idx-dst-ppi' ? { ...s, points: [{ year: 2020, value: 100 }, { year: 2025, value: 118.4 }] } : s)),
      factorSettings: { 'f-exio-computer': { baseYear: 2020, seriesId: null } },
    },
    ledger: {
      imports: [{ id: 'imp-a', fileName: 'kontoplan-2025.xlsx', importedAt: '2026-02-01T09:00:00.000Z', count: 2 }],
      postings: [
        { id: 'p-a', importId: 'imp-a', date: '2025-03-31', account: '6100', accountName: 'Revision', supplier: 'Deloitte', text: 'Faktura', amount: 746_040, currency: 'DKK' },
        { id: 'p-b', importId: 'imp-a', date: '2025-04-30', account: '1000', accountName: 'Bank', supplier: '', text: 'Overførsel', amount: 10_000, currency: 'DKK' },
      ],
      rules: [
        { id: 'r-a', name: 'Revision', type: 'tag', active: true, conditions: [{ id: 'c1', field: 'account', operator: 'is', value: '6100' }], factorId: 'f-exio-obs-dk', category: 1, reason: 'Rådgivning' },
        { id: 'r-b', name: 'Bank', type: 'exclude', active: false, conditions: [{ id: 'c2', field: 'account', operator: 'startsWith', value: '10' }], factorId: null, category: 1, reason: 'Ikke klimarelevant' },
      ],
      disabledRules: [
        { id: 'd-a', ruleId: 'R23', reason: 'Gælder ikke os', editedOn: '2026-11-13' },
      ],
      ownRules: [
        { id: 'E1', priority: 5, searchWord: 'periodisering', appliesTo: null, handling: 'exclude', factorCode: null, factorId: null, moveTo: null, reason: 'Periodisering', approvedOn: '', own: true, editedOn: '2026-12-01', rowId: 'row-E1' },
        { id: 'E2', priority: 12, searchWord: 'Dorte Mandrup', appliesTo: 1, handling: 'include', factorCode: null, factorId: 'f-exio-obs-dk', moveTo: 2, reason: 'Udbudsprojekt', approvedOn: '', own: true, editedOn: '2026-12-01', rowId: 'row-E2' },
      ],
      manual: { 'p-b': { postingId: 'p-b', type: 'exclude', factorId: null, category: null, reason: 'Intern' } },
    },
  }
}

const company = (id: string, name: string, account: AccountData, ownership = [{ fromYear: 2000, pct: 100 }]): Company => ({ id, name, ownership, account })
const group = (...companies: Company[]): GroupData => ({ version: GROUP_VERSION, name: 'Heartland', companies, activeCompanyId: companies[0].id, activePeriodId: companies[0].account.periods[0].id })
const view = (g: GroupData) => ({ activeCompanyId: g.activeCompanyId, activePeriodId: g.activePeriodId })

describe('rows ⇄ group', () => {
  it('round-trips a company that uses every part of the app', () => {
    const g = group(company('c-1', 'Heartland A/S', richAccount()))
    expect(fromRows(toRows(g), view(g))).toEqual(g)
  })

  it('round-trips several companies, ownership shares, an empty account and the group name', () => {
    const g = group(
      company('c-1', 'Heartland A/S', richAccount()),
      company('c-2', 'Heartland Danmark ApS', emptyAccount(), [{ fromYear: 2024, pct: 60 }, { fromYear: 2026, pct: 80 }]),
    )
    const back = fromRows(toRows(g), view(g))
    expect(back).toEqual(g)
    expect(back.name).toBe('Heartland')
  })

  it('gives accounts the app accepts, nothing dropped', () => {
    const back = fromRows(toRows(group(company('c-1', 'Heartland A/S', richAccount()))))
    const parsed = parseAccount(JSON.parse(JSON.stringify(back.companies[0].account)))
    expect(parsed).toMatchObject({ ok: true, dropped: 0 })
  })

  it('puts every row in a table from the schema, keyed so the app can find it again', () => {
    const rows = toRows(group(company('c-1', 'Heartland A/S', richAccount())))
    for (const table of Object.keys(rows)) expect(tables.map((t) => t.name), table).toContain(table)
    expect(rows.hlesg_koncern.has(GROUP_KEY)).toBe(true)
    expect(rows.hlesg_ejerandel.has(naturalKey('c-1', 2000))).toBe(true)
    expect(rows.hlesg_faktorkilde.has(naturalKey('c-1', 'f-s2-fjernvarme-lokal'))).toBe(true)
    expect(rows.hlesg_linje.get('s2-a')).toMatchObject({ hlesg_lokationid: 'loc-1', hlesg_maengde: 120_000, hlesg_energiart: 748100001, hlesg_liste: 748100002 })
    expect(rows.hlesg_linje.get('k5-a')).toMatchObject({ hlesg_lokationid: 'loc-1', hlesg_maengde: 3.2 })
    expect(rows.hlesg_linje.get('k4-a')).toMatchObject({ hlesg_lokationid: null })
    expect(rows.hlesg_postering.get('p-b')).toMatchObject({ hlesg_importid: 'imp-a', hlesg_manuelhandling: 748100002, hlesg_manuelbegrundelse: 'Intern' })
    expect(rows.hlesg_regel.get('r-b')).toMatchObject({ hlesg_raekkefoelge: 1, hlesg_aktiv: false })
    // An own rule is keyed by its record id, and its rule id (E1) lives in the name column.
    // Dataverse's primary key is a GUID: keying the row by "E1" or "M5" fails the create with
    // "Cannot convert the literal 'M5' to the expected type 'Edm.Guid'", which broke every save.
    expect(rows.hlesg_regel.get('row-E1')).toMatchObject({ hlesg_navn: 'E1' })
    expect(rows.hlesg_regel.has('E1')).toBe(false)
  })

  it('never keys a rule row by anything but a record id', () => {
    const a = emptyAccount()
    const account = {
      ...a,
      ledger: {
        ...a.ledger,
        ownRules: [{ id: 'E1', rowId: newId(), priority: 5, searchWord: 'x', appliesTo: null, handling: 'exclude' as const, factorCode: null, factorId: null, moveTo: null, reason: '', approvedOn: '', own: true as const, editedOn: '2026-12-02' }],
        disabledRules: [{ id: newId(), ruleId: 'R33', reason: '', editedOn: '2026-12-02' }],
      },
    }
    const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    for (const key of toRows(group(company('c-1', 'X', account))).hlesg_regel.keys()) {
      expect(guid.test(key), key).toBe(true)
    }
  })

  it('keeps the built-in table out of Dataverse: only chosen factor sources get a row', () => {
    const a = { ...emptyAccount(), factorSources: { 'f-s1-diesel': { kind: 'builtin' as const } } }
    expect(toRows(group(company('c-1', 'X', a))).hlesg_faktorkilde.size).toBe(0)
  })

  it('orders rules by their order column and companies by name, whatever order rows arrive in', () => {
    const g = group(company('c-2', 'Zeta ApS', emptyAccount()), company('c-1', 'Alfa A/S', richAccount()))
    const rows = toRows(g)
    const reversed: Rows = Object.fromEntries(Object.entries(rows).map(([t, m]) => [t, new Map([...m].reverse())]))
    const back = fromRows(reversed)
    expect(back.companies.map((x) => x.name)).toEqual(['Alfa A/S', 'Zeta ApS'])
    expect(back.companies[0].account.ledger.rules.map((r) => r.id)).toEqual(['r-a', 'r-b'])
  })

  it('stores each period as a row keyed by its id, and not the old range columns', () => {
    const rows = toRows(group(company('c-1', 'Heartland A/S', richAccount())))
    expect(rows.hlesg_regnskabsperiode.get('per-25')).toEqual({ hlesg_virksomhedid: 'c-1', hlesg_navn: '2025', hlesg_startdato: '2025-01-01', hlesg_slutdato: '2025-12-31' })
    expect(rows.hlesg_klimaregnskab.get('c-1')).not.toHaveProperty('hlesg_periodestart')
  })

  it('opens the active company at the latest period when the remembered one is gone', () => {
    const g = group(company('c-1', 'Heartland A/S', richAccount()))
    expect(fromRows(toRows(g), { activeCompanyId: 'c-1', activePeriodId: 'gone' }).activePeriodId).toBe('per-25')
  })

  it('reads an empty environment as a group with no companies', () => {
    expect(fromRows(emptyRows())).toMatchObject({ name: 'Koncernen', companies: [] })
  })
})

describe('diff', () => {
  const g = () => group(company('c-1', 'Heartland A/S', richAccount()))

  it('is empty when nothing changed', () => {
    expect(diff(toRows(g()), toRows(g()))).toEqual([])
  })

  it('creates everything into an empty environment, parents before children', () => {
    const ops = diff(emptyRows(), toRows(g()))
    expect(ops.every((o) => o.kind === 'create')).toBe(true)
    const at = (table: string) => ops.findIndex((o) => o.table === table)
    expect(at('hlesg_virksomhed')).toBeLessThan(at('hlesg_lokation'))
    expect(at('hlesg_lokation')).toBeLessThan(at('hlesg_linje'))
    expect(at('hlesg_import')).toBeLessThan(at('hlesg_postering'))
  })

  it('sends only the changed columns of a changed line', () => {
    const after = g()
    after.companies[0].account.scope1Lines[0] = { ...after.companies[0].account.scope1Lines[0], quantity: 150 }
    expect(diff(toRows(g()), toRows(after))).toEqual([{ kind: 'update', table: 'hlesg_linje', key: 's1-a', changes: { hlesg_maengde: 150 } }])
  })

  it('clears a column that was emptied, and only that one', () => {
    const after = g()
    const lines = after.companies[0].account.scope1Lines
    const i = lines.findIndex((l) => l.id === 's1-b')
    lines[i] = { ...lines[i], customFactor: null }
    expect(diff(toRows(g()), toRows(after))).toEqual([{ kind: 'update', table: 'hlesg_linje', key: 's1-b', changes: { hlesg_egenfaktor: null } }])
  })

  it('creates a car before the km line that points to it, and deletes them the other way round', () => {
    const without = g()
    without.companies[0].account.vehicles = []
    without.companies[0].account.scope1Lines = without.companies[0].account.scope1Lines.filter((l) => !l.vehicleId)
    const keys = (from: GroupData, to: GroupData) => diff(toRows(from), toRows(to)).map((o) => `${o.kind} ${o.table} ${o.key}`)
    expect(keys(without, g())).toEqual(['create hlesg_koeretoej car-1', 'create hlesg_koeretoej car-2', 'create hlesg_koeretoej car-3', 'create hlesg_linje s1-a', 'create hlesg_linje s1-km'])
    expect(keys(g(), without)).toEqual(['delete hlesg_linje s1-km', 'delete hlesg_linje s1-a', 'delete hlesg_koeretoej car-3', 'delete hlesg_koeretoej car-2', 'delete hlesg_koeretoej car-1'])
  })

  it('deletes a removed line, and children before the location they point to', () => {
    const after = g()
    after.companies[0].account.scope2Lines = []
    after.companies[0].account.locations = []
    const ops = diff(toRows(g()), toRows(after))
    expect(ops.map((o) => `${o.kind} ${o.table} ${o.key}`)).toEqual(['delete hlesg_linje s2-a', 'delete hlesg_lokation loc-1'])
  })

  it('deletes a company\'s own records too, children before the company (ADR 0019)', () => {
    const two = group(company('c-1', 'Heartland A/S', richAccount()), company('c-2', 'Datter ApS', richAccount2()))
    const ops = diff(toRows(two), toRows(g()))
    expect(ops.every((o) => o.kind === 'delete')).toBe(true)
    // Every row of the company that went, not just the company itself.
    expect(ops.length).toBeGreaterThan(1)
    expect(ops.at(-1)).toEqual({ kind: 'delete', table: 'hlesg_virksomhed', key: 'c-2' })
    expect(ops.some((o) => o.table === 'hlesg_lokation')).toBe(true)
  })

  it('deletes an import\'s postings explicitly, before the import itself', () => {
    const after = g()
    after.companies[0].account.ledger = { ...after.companies[0].account.ledger, imports: [], postings: [], manual: {} }
    expect(diff(toRows(g()), toRows(after))).toEqual([
      { kind: 'delete', table: 'hlesg_postering', key: 'p-b' },
      { kind: 'delete', table: 'hlesg_postering', key: 'p-a' },
      { kind: 'delete', table: 'hlesg_import', key: 'imp-a' },
    ])
  })

  it('records a manual tag on a posting as an update of that posting', () => {
    const after = g()
    after.companies[0].account.ledger.manual['p-a'] = { postingId: 'p-a', type: 'tag', factorId: 'f-exio-obs-dk', category: 1, reason: 'Manuelt tagget' }
    expect(diff(toRows(g()), toRows(after))).toEqual([{
      kind: 'update', table: 'hlesg_postering', key: 'p-a',
      changes: { hlesg_manuelhandling: 748100001, hlesg_manuelfaktor: 'f-exio-obs-dk', hlesg_manuelkategori: 1, hlesg_manuelbegrundelse: 'Manuelt tagget' },
    }])
  })

  it('moves rules by updating only their order', () => {
    const after = g()
    after.companies[0].account.ledger.rules.reverse()
    const ops = diff(toRows(g()), toRows(after))
    expect(ops).toHaveLength(2)
    expect(ops).toEqual(expect.arrayContaining([
      { kind: 'update', table: 'hlesg_regel', key: 'r-a', changes: { hlesg_raekkefoelge: 1 } },
      { kind: 'update', table: 'hlesg_regel', key: 'r-b', changes: { hlesg_raekkefoelge: 0 } },
    ]))
  })
})

/** A second company with its own ids, so two companies don't share keys. */
function richAccount2(): AccountData {
  const a = richAccount()
  const re = <T extends { id: string }>(xs: T[]) => xs.map((x) => ({ ...x, id: `${x.id}-2` }))
  return {
    ...a,
    periods: re(a.periods),
    locations: re(a.locations),
    vehicles: re(a.vehicles),
    scope1Lines: re(a.scope1Lines).map((l) => (l.vehicleId ? { ...l, vehicleId: `${l.vehicleId}-2` } : l)),
    scope2Lines: re(a.scope2Lines).map((l) => ({ ...l, locationId: 'loc-1-2' })),
    cat1Lines: re(a.cat1Lines), cat4Lines: re(a.cat4Lines), cat4SpendLines: re(a.cat4SpendLines), cat5Lines: re(a.cat5Lines), cat6Lines: re(a.cat6Lines),
    surveys: re(a.surveys), investments: re(a.investments), addedFactorYears: re(a.addedFactorYears),
    ledger: { imports: re(a.ledger.imports), postings: re(a.ledger.postings).map((p) => ({ ...p, importId: 'imp-a-2' })), rules: re(a.ledger.rules), disabledRules: re(a.ledger.disabledRules), ownRules: a.ledger.ownRules.map((r) => ({ ...r, rowId: `${r.rowId}-2` })), manual: {} },
  }
}

describe('migrateLegacyPeriods', () => {
  // As loaded from an environment that had the old range columns and no period rows yet.
  const legacy = (start: string | null, end: string | null) => {
    const rows = toRows(group(company('c-1', 'Heartland A/S', emptyAccount())))
    rows.hlesg_regnskabsperiode.clear()
    Object.assign(rows.hlesg_klimaregnskab.get('c-1')!, { hlesg_periodestart: start, hlesg_periodeslut: end })
    return rows
  }

  it('makes a company’s old range its period, keyed by the company, and drops the old columns', () => {
    const rows = legacy('2024-07-01', '2025-06-30')
    const made = migrateLegacyPeriods(rows)
    expect([...made]).toEqual(['c-1'])
    expect(rows.hlesg_regnskabsperiode.get('c-1')).toEqual({ hlesg_virksomhedid: 'c-1', hlesg_navn: '2024/25', hlesg_startdato: '2024-07-01', hlesg_slutdato: '2025-06-30' })
    expect(rows.hlesg_klimaregnskab.get('c-1')).not.toHaveProperty('hlesg_periodestart')
    expect(fromRows(rows).companies[0].account.periods).toEqual([{ id: 'c-1', name: '2024/25', start: '2024-07-01', end: '2025-06-30' }])
  })

  it('uses last year when the old range is missing or invalid', () => {
    for (const [start, end] of [[null, null], ['2025-12-31', '2025-01-01']] as const) {
      const rows = legacy(start, end)
      migrateLegacyPeriods(rows, new Date('2026-11-11'))
      expect(rows.hlesg_regnskabsperiode.get('c-1')).toMatchObject({ hlesg_navn: '2025', hlesg_startdato: '2025-01-01', hlesg_slutdato: '2025-12-31' })
    }
  })

  it('leaves a company that already has periods alone', () => {
    const rows = toRows(group(company('c-1', 'Heartland A/S', richAccount())))
    Object.assign(rows.hlesg_klimaregnskab.get('c-1')!, { hlesg_periodestart: '2020-01-01', hlesg_periodeslut: '2020-12-31' })
    expect(migrateLegacyPeriods(rows).size).toBe(0)
    expect([...rows.hlesg_regnskabsperiode.keys()]).toEqual(['per-24', 'per-25'])
    expect(rows.hlesg_klimaregnskab.get('c-1')).not.toHaveProperty('hlesg_periodestart')
  })

  it('needs no change to save the group as it was loaded', () => {
    const rows = legacy('2025-01-01', '2025-12-31')
    migrateLegacyPeriods(rows)
    expect(diff(rows, toRows(fromRows(rows)))).toEqual([])
  })
})

describe('category 15 revenue in thousands (ADR 0024)', () => {
  const withRevenue = (revenueDKK: number | null, revenueLocal: number | null = null) => {
    const a = richAccount()
    a.investments = a.investments.map((i) => (i.id === 'inv-b' ? { ...i, revenueDKK, revenueLocal } : i))
    return group(company('c-1', 'Heartland A/S', a))
  }
  const holding = (g: GroupData) => g.companies[0].account.investments.find((i) => i.id === 'inv-b')!

  it('stores revenue over 100 bn, which a decimal column can’t hold in units, and reads it back', () => {
    const rows = toRows(withRevenue(100_937_926_370.36984, 2_500_000_000_000))
    expect(rows.hlesg_investering.get('inv-b')).toMatchObject({
      hlesg_omsaetningtdkk: 100_937_926.37037, hlesg_omsaetningtlokal: 2_500_000_000, hlesg_omsaetningdkk: null, hlesg_omsaetninglokal: null,
    })
    expect(holding(fromRows(rows))).toMatchObject({ revenueDKK: 100_937_926_370.37, revenueLocal: 2_500_000_000_000 })
  })

  it('needs no change to save revenue as it was loaded', () => {
    const rows = toRows(withRevenue(9_320_772.331000008, 0.1))
    expect(diff(rows, toRows(fromRows(rows)))).toEqual([])
  })

  it('reads revenue saved in units before, and moves it to thousands on the next save', () => {
    const rows = toRows(withRevenue(null))
    const row = rows.hlesg_investering.get('inv-b')!
    delete row.hlesg_omsaetningtdkk
    row.hlesg_omsaetningdkk = 81_635_610_972.14381
    const loaded = fromRows(rows)
    expect(holding(loaded).revenueDKK).toBe(81_635_610_972.14381)
    expect(diff(rows, toRows(loaded))).toEqual([
      { kind: 'update', table: 'hlesg_investering', key: 'inv-b', changes: { hlesg_omsaetningtdkk: 81_635_610.972144, hlesg_omsaetningdkk: null } },
    ])
  })
})
