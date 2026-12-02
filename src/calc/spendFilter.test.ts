import { describe, expect, it } from 'vitest'
import { emptySpendFilter, filterSpendRows, isSpendFiltered, spendFilterOptions, spendRowStatus, type SpendFilter } from './spendFilter'
import type { SpendLine, SpendResult } from './spend'

type Row = SpendResult & { source: 'manual' | 'ledger' }

const group = (id: string, label: string, sector: string, excluded?: string) => ({ id, label, sector, factorId: `f-${id}`, ...(excluded ? { excluded } : {}) })

const row = (id: string, line: Partial<SpendLine>, g: ReturnType<typeof group>, extra: Partial<Row> = {}): Row => ({
  line: { id, group: g.id, date: '2025-08-01', amount: -1000, currency: 'DKK', ...line },
  group: g, share: 1, factor: null, factorValue: 0.1, amountInFactorCurrency: -134, factorCurrency: 'EUR',
  rateDate: null, regulatedFactorValue: 0.1,
  deflation: { status: 'not-spend', ratio: 1, baseYear: null, year: null, indexYear: null, indexNow: null, indexBase: null, series: null },
  tCO2e: -0.013, pending: false, excluded: false, warning: null, source: 'manual', ...extra,
})

const it1 = group('g-it', 'IT, software', 'Computer and Related Services')
const rent = group('g-rent', 'Leje af lokaler', 'Real estate services')
const bank = group('g-bank', 'Bankgebyrer', 'Financial intermediation', 'Ikke en fysisk vare')

const bloomberg = row('r1', { description: 'Bloomberg services for august 2025' }, it1, { source: 'ledger' })
const coupa = row('r2', { date: '2025-09-01', description: 'Coupa Treasury' }, it1, { pending: true })
const husleje = row('r3', { date: '2025-01-01', dateTo: '2025-12-31', description: 'Husleje hele året' }, rent)
const gebyr = row('r4', { date: '2025-10-15', description: 'Gebyrer Q3' }, bank, { excluded: true, pending: false })
const all = [bloomberg, coupa, husleje, gebyr]

const ids = (f: Partial<SpendFilter>) => filterSpendRows(all, { ...emptySpendFilter, ...f }).map((r) => r.line.id)

describe('spendRowStatus', () => {
  it('reads excluded before pending, since an excluded group awaits nothing', () => {
    expect(spendRowStatus({ excluded: true, pending: true })).toBe('excluded')
    expect(spendRowStatus({ excluded: false, pending: true })).toBe('pending')
    expect(spendRowStatus({ excluded: false, pending: false })).toBe('counts')
  })
})

describe('filterSpendRows', () => {
  it('shows everything without a filter', () => {
    expect(ids({})).toEqual(['r1', 'r2', 'r3', 'r4'])
    expect(isSpendFiltered(emptySpendFilter)).toBe(false)
    expect(isSpendFiltered({ ...emptySpendFilter, search: '  ' })).toBe(false)
    expect(isSpendFiltered({ ...emptySpendFilter, group: 'g-it' })).toBe(true)
  })

  it('searches the type, the sector and the description', () => {
    expect(ids({ search: 'bloomberg' })).toEqual(['r1'])
    expect(ids({ search: 'IT' })).toEqual(['r1', 'r2'])
    expect(ids({ search: 'Computer and Related' })).toEqual(['r1', 'r2'])
    // Every word has to match, in any of the three.
    expect(ids({ search: 'coupa treasury' })).toEqual(['r2'])
    expect(ids({ search: 'coupa husleje' })).toEqual([])
  })

  it('filters by type, status and source', () => {
    expect(ids({ group: 'g-it' })).toEqual(['r1', 'r2'])
    expect(ids({ status: 'pending' })).toEqual(['r2'])
    expect(ids({ status: 'excluded' })).toEqual(['r4'])
    expect(ids({ status: 'counts' })).toEqual(['r1', 'r3'])
    expect(ids({ source: 'ledger' })).toEqual(['r1'])
  })

  it('combines filters', () => {
    expect(ids({ group: 'g-it', status: 'counts' })).toEqual(['r1'])
    expect(ids({ group: 'g-it', search: 'husleje' })).toEqual([])
  })

  it('keeps a line whose period overlaps the dates, not only one that starts inside them', () => {
    // Husleje runs 1.1–31.12. Asking for August must not hide it.
    expect(ids({ from: '2025-08-01', to: '2025-08-31' })).toEqual(['r1', 'r3'])
    expect(ids({ from: '2025-09-01' })).toEqual(['r2', 'r3', 'r4'])
    expect(ids({ to: '2025-08-31' })).toEqual(['r1', 'r3'])
    expect(ids({ from: '2026-01-01' })).toEqual([])
  })
})

describe('spendFilterOptions', () => {
  it('names the account number for a row that came from the ledger', () => {
    // Line asked for this: a posting is looked up by its account, so "210003 — IT, software".
    const fromLedger = row('r9', { description: 'Bloomberg' }, group('konto-210003', 'IT, software', 'Computer and Related Services'))
    const unknown = row('r10', {}, group('konto-ukendt', 'Konto ', ''))
    expect(spendFilterOptions([fromLedger, unknown]).groups).toEqual([
      { value: 'konto-210003', label: '210003 — IT, software', count: 1 },
      { value: 'konto-ukendt', label: 'Konto ', count: 1 },
    ])
  })

  it('lists each type, status and source once, with counts', () => {
    const o = spendFilterOptions(all)
    expect(o.groups).toEqual([
      { value: 'g-bank', label: 'Bankgebyrer', count: 1 },
      { value: 'g-it', label: 'IT, software', count: 2 },
      { value: 'g-rent', label: 'Leje af lokaler', count: 1 },
    ])
    expect(o.statuses).toEqual([
      { value: 'counts', label: 'Tæller med', count: 2 },
      { value: 'pending', label: 'Afventer', count: 1 },
      { value: 'excluded', label: 'Ekskluderet', count: 1 },
    ])
    expect(o.sources).toEqual([
      { value: 'ledger', label: 'Fra kontoplan', count: 1 },
      { value: 'manual', label: 'Indtastet', count: 3 },
    ])
  })

  it('has no source options when the rows do not say where they came from', () => {
    expect(spendFilterOptions([{ ...bloomberg, source: undefined } as unknown as SpendResult]).sources).toEqual([])
  })
})
