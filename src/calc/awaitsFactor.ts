// A posting that counts in the account but has no usable factor, so it contributes nothing.
//
// Status (docs/adr/0036) says whether a posting counts: included, excluded or untagged. It says
// nothing about whether the account can actually be calculated from it. A tag exception saved
// without a factor, or one pointing at a factor still awaiting a value, leaves a posting that is
// "Medtaget" and contributes 0: Scope 3 shows the line as "Afventer" while Kontoplan counted it
// among the finished ones and no filter could find it. This is how Kontoplan finds them.

import type { Factor } from '../data/factors'
import type { ClassifiedPosting } from './ledger'

/** Factor id → value, built once: a ledger has far more postings than the table has factors. */
export const factorValues = (factors: readonly Pick<Factor, 'id' | 'value'>[]): ReadonlyMap<string, number | null> =>
  new Map(factors.map((f) => [f.id, f.value]))

/**
 * Whether a posting counts in the account but cannot be calculated: no factor at all, a factor
 * that is no longer in the table, or one whose value is still awaiting entry. Excluded and
 * untagged postings are not awaiting anything — they are already decided.
 */
export function awaitsFactor(c: ClassifiedPosting, values: ReadonlyMap<string, number | null>): boolean {
  if (c.status !== 'included') return false
  if (c.factorId === null) return true
  return (values.get(c.factorId) ?? null) === null
}

/** How many of the postings count but cannot be calculated. */
export const awaitingCount = (classified: readonly ClassifiedPosting[], values: ReadonlyMap<string, number | null>): number =>
  classified.reduce((n, c) => (awaitsFactor(c, values) ? n + 1 : n), 0)
