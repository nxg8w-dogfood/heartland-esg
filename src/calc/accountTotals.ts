// One company's climate account summed up for a period: the figures the Scope pages show, in
// one place, plus what's still missing. The group summary is built from this.

import { appRates } from './exchangeRates'
import type { Factor } from '../data/factors'
import type { Relevance } from '../scope3/relevance'
import type { AccountData } from '../storage/account'
import { category7 } from './commuting'
import type { Period } from './dates'
import { category15, type Category15 } from './investments'
import { classifyLedger, ledgerSpendLines } from './ledger'
import { scope1Summary } from './scope1'
import { scope2Summary } from './scope2'
import { category1, category3, category4, category5, category6, ledgerSpend, scope3Categories } from './scope3'
import { resolveScope1Lines } from './vehicles'

/** The categories the app calculates, by number. The others are listed but not calculated. */
export const calculatedCategories = [1, 2, 3, 4, 5, 6, 7, 15] as const

/** Scope 3 counts a category only when it's marked relevant. */
export function includedScope3Total(byCategory: Record<number, number>, relevance: Relevance): number {
  return Object.entries(byCategory).reduce((t, [nr, v]) => (relevance[Number(nr)]?.relevant ? t + v : t), 0)
}

export type AccountTotals = {
  /** tCO2e */
  scope1: number
  scope2Location: number
  scope2Market: number
  /** Relevant categories only */
  scope3: number
  /** tCO2e per calculated category, whether relevant or not */
  scope3ByCategory: Record<number, number>
  cat15: Category15
  /** What makes these figures incomplete, in words */
  issues: string[]
}

/** The totals, and each part's own summary, for the overview's drill-down */
export type AccountDetails = ReturnType<typeof accountDetails>

export function accountTotals(account: AccountData, factors: readonly Factor[], period: Period): AccountTotals {
  return accountDetails(account, factors, period).totals
}

export function accountDetails(account: AccountData, factors: readonly Factor[], period: Period) {
  // The same lines as on the Scope 1 and Scope 3 pages: a line in km gets its litres from the car.
  const s1 = scope1Summary(account.scope1Lines, factors, period, account.vehicles)
  const scope1Litres = resolveScope1Lines(account.scope1Lines, account.vehicles)
  const s2 = scope2Summary(account.locations, account.scope2Lines, factors, period, account.ppas)
  const classified = classifyLedger(account.ledger)
  const fromLedger = (nr: number) => ledgerSpend(ledgerSpendLines(classified, nr), factors, appRates, account.deflation, period)
  const cat1 = category1(account.cat1Lines, factors, appRates, account.deflation, period, ledgerSpendLines(classified, 1))
  const cat2 = fromLedger(2)
  const cat6Spend = fromLedger(6)
  const cat3 = category3(scope1Litres, s2, factors, period, account.category3Params)
  const cat4 = category4(account.cat4Lines, account.cat4SpendLines, factors, appRates, account.deflation, period)
  const cat5 = category5(account.cat5Lines, factors, period)
  const cat6 = category6(account.cat6Lines, factors, period)
  const cat7 = category7(account.surveys, factors, period)
  const cat15 = category15(account.investments, appRates, period, factors, account.deflation)
  const scope3ByCategory: Record<number, number> = { 1: cat1.total, 2: cat2.total, 3: cat3.total, 4: cat4.total, 5: cat5.total, 6: cat6.total + cat6Spend.total, 7: cat7.total, 15: cat15.total }
  const relevant = (nr: number) => account.relevance[nr]?.relevant ?? false

  const issues: string[] = []
  const lines = (n: number, what: string) => issues.push(`${n} ${n === 1 ? 'linje' : 'linjer'} i ${what} afventer en faktor`)
  if (s1.pendingCount) lines(s1.pendingCount, 'Scope 1')
  if (s2.pendingMarket) issues.push('Scope 2 market-based afventer en residualmiks')
  if (s2.pendingHeating) issues.push('Fjernvarme afventer en lokal leverandørfaktor')
  if (s2.invalidCount) issues.push(`${s2.invalidCount} Scope 2-linjer har en værdi, der ikke er et tal`)
  if (relevant(1) && cat1.pendingCount) lines(cat1.pendingCount, 'kategori 1')
  if (relevant(2) && cat2.pendingCount) lines(cat2.pendingCount, 'kategori 2')
  if (relevant(3) && cat3.heatingPending) issues.push('Kategori 3 afventer distributionstabet for fjernvarme')
  if (relevant(4) && cat4.pendingCount) lines(cat4.pendingCount, 'kategori 4')
  if (relevant(5) && cat5.pendingCount) lines(cat5.pendingCount, 'kategori 5')
  if (relevant(6) && cat6.pendingCount + cat6Spend.pendingCount) lines(cat6.pendingCount + cat6Spend.pendingCount, 'kategori 6')
  if (relevant(7) && cat7.yearsWithoutSurvey.length) issues.push(`Kategori 7 mangler en pendlerundersøgelse for ${cat7.yearsWithoutSurvey.join(', ')}`)
  if (relevant(7) && cat7.duplicateYears.length) issues.push(`Kategori 7 har flere undersøgelser for ${cat7.duplicateYears.join(', ')}`)
  const noDistance = cat7.surveys.reduce((t, r) => t + r.unansweredRespondents, 0)
  if (relevant(7) && noDistance) {
    issues.push(`${noDistance} ${noDistance === 1 ? 'pendlerbesvarelse hører' : 'pendlerbesvarelser hører'} til et transportmiddel uden afstand eller kontordage og mangler i totalen`)
  }
  const badDays = cat7.surveys.flatMap((r) => r.modes.filter((m) => m.invalid)).length
  if (relevant(7) && badDays) issues.push(`${badDays} ${badDays === 1 ? 'transportmiddel har' : 'transportmidler har'} flere kontordage pr. uge, end ugen har dage, og tæller ikke med`)
  if (relevant(15) && cat15.pendingCount) issues.push(`${cat15.pendingCount} investeringer i kategori 15 mangler data`)
  if (relevant(15) && cat15.duplicates.length) issues.push(`Kategori 15 har den samme investering flere gange for de samme måneder`)
  const notCalculated = scope3Categories.filter((c) => relevant(c.nr) && !(calculatedCategories as readonly number[]).includes(c.nr))
  if (notCalculated.length) issues.push(`Scope 3-kategori ${notCalculated.map((c) => c.nr).join(', ')} er markeret relevant, men beregnes ikke i appen endnu`)
  const noReason = scope3Categories.filter((c) => !account.relevance[c.nr]?.reason.trim())
  if (noReason.length) issues.push(`Scope 3-kategori ${noReason.map((c) => c.nr).join(', ')} mangler en begrundelse for relevansen`)

  const totals: AccountTotals = {
    scope1: s1.total,
    scope2Location: s2.locationTotal,
    scope2Market: s2.marketTotal,
    scope3: includedScope3Total(scope3ByCategory, account.relevance),
    scope3ByCategory,
    cat15,
    issues,
  }
  return { totals, s1, s2, cat1, cat2, cat3, cat4, cat5, cat6, cat6Spend, cat7, cat15 }
}
