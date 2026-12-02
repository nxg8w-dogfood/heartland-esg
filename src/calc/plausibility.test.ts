import { describe, expect, it } from 'vitest'
import { implausibleHoldings, implausibleScopes, implausibleTotals, limits } from './plausibility'
import type { AccountTotals } from './accountTotals'
import type { InvestmentResult } from './investments'

const totals = (over: Partial<AccountTotals> = {}): AccountTotals => ({
  scope1: 18.2, scope2Location: 33.7, scope2Market: 58, scope3: 1_323,
  scope3ByCategory: {}, cat15: {} as AccountTotals['cat15'], issues: [], ...over,
})

const holding = (over: Partial<InvestmentResult['investment']> = {}, row: Partial<InvestmentResult> = {}): InvestmentResult => ({
  investment: {
    id: 'i1', date: '2025-12-31', company: 'Donau Agro ApS', ownershipPct: 48.93,
    accountingMethod: 'Ass.', climateMethod: '', dataSource: '', basis: 'Revenue',
    totalKgCO2e: null, revenueDKK: 120e6, revenueLocal: null, localCurrency: 'DKK',
    rateLocalToDKK: null, investmentDKK: null, factorKgPerEUR: 0.127, factorSource: '', country: 'Danmark',
    ...over,
  } as InvestmentResult['investment'],
  included: true, excluded: false, kgCO2e: 2_000_000,
  ...row,
} as InvestmentResult)

describe('implausibleTotals', () => {
  it('says nothing about figures a reader would accept', () => {
    expect(implausibleTotals(totals(), [holding()])).toEqual([])
  })

  it('catches an investee revenue that looks like thousands read as kroner', () => {
    // 350 bn DKK for a portfolio holding: the signature of a t.kr. export read as kroner.
    const [w] = implausibleTotals(totals(), [holding({ revenueDKK: 350e9 })])
    expect(w).toMatchObject({ where: 'Kategori 15 — Donau Agro ApS', value: 'Omsætning 350,0 mia. kr.' })
    expect(w.check).toContain('tusinder')
  })

  it('catches one holding carrying an industrial plant\'s worth of emissions', () => {
    const [w] = implausibleTotals(totals(), [holding({}, { kgCO2e: 5_000_000_000 })])
    expect(w).toMatchObject({ where: 'Kategori 15 — Donau Agro ApS', value: '5.000.000 tCO2e' })
  })

  it('asks about kg and tonnes when the investee reported its own emissions', () => {
    const [w] = implausibleTotals(totals(), [holding({ basis: 'CO2e' }, { kgCO2e: 5_000_000_000 })])
    expect(w.check).toContain('tons, men læst som kg')
  })

  it('leaves out a holding that is excluded or outside the period', () => {
    const big = { kgCO2e: 5_000_000_000 }
    expect(implausibleTotals(totals(), [holding({}, { ...big, excluded: true })])).toEqual([])
    expect(implausibleTotals(totals(), [holding({}, { ...big, included: false })])).toEqual([])
  })

  it('catches each scope, and says what the number would mean', () => {
    const out = implausibleTotals(totals({ scope1: 18_231, scope2Market: 57_973, scope3: 450_834_270 }))
    expect(out.map((w) => w.where)).toEqual(['Scope 1', 'Scope 2', 'Scope 3'])
    expect(out[0]).toMatchObject({ value: '18.231 tCO2e' })
    expect(out[0].means).toContain('diesel')
    expect(out[1]).toMatchObject({ value: '57.973 tCO2e' })
    expect(out[2]).toMatchObject({ value: '450.834.270 tCO2e' })
  })

  it('reads Scope 2 at whichever of the two methods is larger', () => {
    expect(implausibleTotals(totals({ scope2Location: 20_000, scope2Market: 5 }))).toHaveLength(1)
    expect(implausibleTotals(totals({ scope2Location: 5, scope2Market: 20_000 }))).toHaveLength(1)
  })

  it('stays quiet exactly at a limit, so a threshold is a ceiling and not a trap', () => {
    expect(implausibleTotals(totals({ scope1: limits.scope1TCO2e }))).toEqual([])
    expect(implausibleTotals(totals({ scope1: limits.scope1TCO2e + 1 }))).toHaveLength(1)
  })
})

describe('one page at a time', () => {
  it('asks only about the scopes the caller gives it', () => {
    expect(implausibleScopes({ scope3: 1_090_992 }).map((w) => w.where)).toEqual(['Scope 3'])
    expect(implausibleScopes({})).toEqual([])
  })

  it('asks about the holdings without the rest of the account', () => {
    const out = implausibleHoldings([holding({}, { kgCO2e: 5_000_000_000 })])
    expect(out.map((w) => w.where)).toEqual(['Kategori 15 — Donau Agro ApS'])
  })

  it('together they are what the whole account asks', () => {
    const t = totals({ scope3: 1_090_992 })
    const rows = [holding({ revenueDKK: 350e9 })]
    expect(implausibleTotals(t, rows)).toEqual([...implausibleHoldings(rows), ...implausibleScopes(t)])
  })
})
