// An exception that can never win, because an earlier one always gets there first.
//
// Exceptions are matched in order and the first that matches a posting decides it (docs/adr/0015).
// That is deliberate, but it fails silently: a broad exception written early takes the postings a
// narrower one written later was meant for, and the narrower one simply does nothing. Nothing on
// the Undtagelser page said so — the rule looked fine and hit 0 postings, the same as one whose
// conditions match nothing at all. These two cases need telling apart.

import { ruleMatches, type Posting, type Rule } from './ledger'

/** A rule that could decide a posting: active, and with at least one condition filled in. */
const usable = (r: Rule) => r.active && r.conditions.some((c) => c.value.trim() !== '')

/**
 * Exception id → the id of the earlier exception that always beats it, for every exception that
 * matches at least one posting but decides none. An exception that matches nothing at all is not
 * shadowed; it is simply unused, which the hit count already shows.
 */
export function shadowedExceptions(rules: readonly Rule[], postings: readonly Posting[]): Map<string, string> {
  const inOrder = rules.filter(usable)
  if (inOrder.length < 2) return new Map()
  const decided = new Set<string>()
  const beatenBy = new Map<string, string>()
  for (const p of postings) {
    let winner: Rule | null = null
    for (const r of inOrder) {
      if (!ruleMatches(r, p)) continue
      if (!winner) {
        winner = r
        decided.add(r.id)
      } else if (!beatenBy.has(r.id)) {
        beatenBy.set(r.id, winner.id)
      }
    }
  }
  // A rule that decides even one posting is doing its job, whatever else it also matches.
  for (const id of decided) beatenBy.delete(id)
  return beatenBy
}
