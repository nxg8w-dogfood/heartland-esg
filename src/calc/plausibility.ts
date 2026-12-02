// A smell test on the finished figures: numbers the arithmetic accepts but a reader would not.
//
// Every unit conversion in the app is correct, which is exactly why a wrong input passes through
// unquestioned — Heartland A/S showed 450.910.474 tCO2e for 2025 and nothing said a word. These
// checks catch the magnitude, not the maths: a revenue in t.kr. read as kroner, a consumption in
// MWh read as kWh, an investee's emissions in kg read as tonnes. Each is a thousandfold error, so
// the thresholds sit far above any real figure for a company of this kind and well below a
// thousandfold mistake. They are a smell test, not a rule: passing proves nothing.
//
// A warning names the number, what it would mean in the real world, and what to look at. Without
// the middle part it is nagging; with it the reader can judge in a second whether it is wrong.

import type { AccountTotals } from './accountTotals'
import type { InvestmentResult } from './investments'

export type Implausible = {
  /** Where it is, e.g. "Kategori 15 — Donau Agro ApS" */
  where: string
  /** The figure as the reader sees it */
  value: string
  /** What that figure would mean, so the reader can judge it */
  means: string
  /** What to look at first */
  check: string
}

/**
 * Thresholds. Each is an order of magnitude above anything this group plausibly reports and three
 * below what the matching thousandfold error produces, so a real figure never trips one.
 */
export const limits = {
  /** Only a handful of Nordic companies exceed this; a portfolio holding reaching it is suspect. */
  investeeRevenueDKK: 100e9,
  /** One holding at the scale of a mid-sized industrial plant. */
  holdingTCO2e: 100_000,
  /** About 4 million litres of diesel. */
  scope1TCO2e: 10_000,
  /** About 135 GWh of Danish grid electricity. */
  scope2TCO2e: 10_000,
  scope3TCO2e: 1_000_000,
}

const dk = (n: number, decimals = 0) =>
  n.toLocaleString('da-DK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

const billions = (n: number) => `${dk(n / 1e9, 1)} mia. kr.`

/** A figure a caller left out is nothing to ask about. */
const finite = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)

/**
 * The figures worth a second look, most alarming first. `rows` is category 15's holdings, which
 * are checked one by one: a single wrong investee is invisible in the category's total.
 */
export function implausibleTotals(totals: AccountTotals, rows: readonly InvestmentResult[] = []): Implausible[] {
  return [...implausibleHoldings(rows), ...implausibleScopes(totals)]
}

/**
 * The holdings worth a second look. A page that shows kategori 15 can warn where the wrong figure
 * is entered, without knowing the rest of the account.
 */
export function implausibleHoldings(rows: readonly InvestmentResult[]): Implausible[] {
  const found: Implausible[] = []
  for (const r of rows) {
    if (r.excluded || !r.included) continue
    const revenue = r.investment.revenueDKK
    if (revenue !== null && Math.abs(revenue) > limits.investeeRevenueDKK) {
      found.push({
        where: `Kategori 15 — ${r.investment.company}`,
        value: `Omsætning ${billions(revenue)}`,
        means: 'Større end næsten alle nordiske selskaber.',
        check: 'Er tallet i tusinder i eksporten fra koncernsystemet, men læst som kroner?',
      })
    }
    const t = r.kgCO2e / 1000
    if (t > limits.holdingTCO2e) {
      found.push({
        where: `Kategori 15 — ${r.investment.company}`,
        value: `${dk(t)} tCO2e`,
        means: 'På størrelse med et mellemstort industrianlæg, fra én investering.',
        check: r.investment.basis === 'CO2e'
          ? 'Er selskabets udledning angivet i tons, men læst som kg?'
          : 'Tjek omsætningen og ejerandelen på investeringen.',
      })
    }
  }

  return found
}

/**
 * The scope totals worth a second look. Each figure is optional, so a page that shows one scope
 * asks about that one alone.
 */
export function implausibleScopes(totals: Partial<Pick<AccountTotals, 'scope1' | 'scope2Location' | 'scope2Market' | 'scope3'>>): Implausible[] {
  const found: Implausible[] = []

  if (finite(totals.scope1) > limits.scope1TCO2e) {
    found.push({
      where: 'Scope 1',
      value: `${dk(finite(totals.scope1))} tCO2e`,
      means: 'Svarer til at brænde omkring 4 mio. liter diesel af.',
      check: 'Tjek enhederne på aktivitetslinjerne — er en mængde angivet i MWh, men læst som kWh?',
    })
  }

  const scope2 = Math.max(finite(totals.scope2Location), finite(totals.scope2Market))
  if (scope2 > limits.scope2TCO2e) {
    found.push({
      where: 'Scope 2',
      value: `${dk(scope2)} tCO2e`,
      means: 'Svarer til omkring 135 GWh el — en mellemstor bys forbrug.',
      check: 'Tjek enhederne på elforbruget og fjernvarmen.',
    })
  }

  if (finite(totals.scope3) > limits.scope3TCO2e) {
    found.push({
      where: 'Scope 3',
      value: `${dk(finite(totals.scope3))} tCO2e`,
      means: 'En million tons er på niveau med et helt lands mindre sektorer.',
      check: 'Se de enkelte kategorier — som regel kommer det fra én kategori med ét forkert tal.',
    })
  }

  return found
}
