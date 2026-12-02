// Power purchase agreements, market-based only.
//
// A PPA covers a quantity of electricity, not a site. Under the GHG Protocol's Scope 2 Guidance a
// contractual instrument applies to the MWh it actually covers, and whatever is left carries the
// residual mix. Treating a PPA as "this location is green" zeroes consumption nobody bought a
// certificate for, and Scope 2 market-based is the figure most likely to be quoted outside.
//
// A PPA never touches location-based: that one reports the grid the electricity physically came
// from, whatever was bought contractually.

import type { Period } from './dates'
import { overlapDays } from './dates'

export type Ppa = {
  id: string
  locationId: string
  /** What the agreement is called, e.g. "Vindpark Kriegers Flak" */
  name: string
  /** The period the agreement covers (ISO dates, inclusive) */
  from: string
  to: string
  /** kWh covered over that whole period; null until someone enters it */
  coveredKWh: number | null
  /**
   * kg CO2e/kWh for the covered electricity. A PPA with cancelled certificates is 0, which is the
   * default; a PPA without them is not, and then the figure has to come from the contract.
   */
  factorValue: number | null
  /** Where the figure comes from: the contract, the cancellation statement */
  reference: string
}

export type Coverage = {
  /** Share of the location's electricity in the period that the agreements cover, 0–1 */
  share: number
  /** kWh covered inside the period */
  coveredKWh: number
  /** The weighted factor for the covered part, kg CO2e/kWh; null when an agreement lacks one */
  factorValue: number | null
  /** The agreements that reach into the period, most covering first */
  ppas: Ppa[]
  /** True when more was contracted than consumed, so the cover is capped at everything */
  capped: boolean
}

export const noCoverage: Coverage = { share: 0, coveredKWh: 0, factorValue: null, ppas: [], capped: false }

/** The part of an agreement's covered kWh that falls inside the period, pro rata by days. */
function inPeriod(ppa: Ppa, period: Period): number {
  if (!ppa.from || !ppa.to || ppa.to < ppa.from) return 0
  const own = { start: ppa.from, end: ppa.to }
  const days = overlapDays(own, own)
  if (days <= 0) return 0
  const overlap = overlapDays(own, period)
  const covered = typeof ppa.coveredKWh === 'number' && Number.isFinite(ppa.coveredKWh) ? ppa.coveredKWh : 0
  return Math.max(0, covered) * (overlap / days)
}

/**
 * What the agreements cover of one location's electricity in the period.
 *
 * The cover is a share of every line rather than whole lines in date order: a share needs no rule
 * about which kWh were covered first, which the contract does not say either, and it gives the
 * same answer however the bills happen to be split.
 */
export function ppaCoverage(ppas: readonly Ppa[], period: Period, locationKWh: number): Coverage {
  const mine = ppas.filter((p) => inPeriod(p, period) > 0).sort((a, b) => inPeriod(b, period) - inPeriod(a, period))
  if (mine.length === 0 || locationKWh <= 0) return noCoverage

  const contracted = mine.reduce((t, p) => t + inPeriod(p, period), 0)
  const capped = contracted > locationKWh
  const coveredKWh = Math.min(contracted, locationKWh)
  // Weighted by what each agreement covers, so two agreements at different factors blend.
  const missing = mine.some((p) => p.factorValue === null)
  const factorValue = missing
    ? null
    : mine.reduce((t, p) => t + inPeriod(p, period) * (p.factorValue ?? 0), 0) / contracted

  return { share: coveredKWh / locationKWh, coveredKWh, factorValue, ppas: mine, capped }
}
