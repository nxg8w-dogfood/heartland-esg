import type { Rule } from '../calc/ledger'
import { newId } from '../newId'

/**
 * A new exception rule for postings whose text contains `text`, as made from a posting on
 * Kontoplan. It starts as "Udelad": an undtagelse that leaves the postings out changes no
 * number on its own and needs neither a factor nor a category, so saving it half-finished is
 * harmless. Including instead is a deliberate choice, and then the factor has to be picked.
 */
export function textRule(text: string, category: number | null): Rule {
  const value = text.trim()
  return {
    id: newId(),
    name: `Posteringstekst: ${value}`,
    type: 'exclude',
    active: true,
    conditions: [{ id: newId(), field: 'text', operator: 'contains', value }],
    factorId: null,
    category: category ?? 1,
    reason: '',
  }
}

/** A new, empty exception, the `n`th. Starts as "Udelad", for the reason on textRule. */
export const blankException = (n: number): Rule => ({
  id: newId(), name: `Undtagelse ${n}`, type: 'exclude', active: true, conditions: [{ id: newId(), field: 'account', operator: 'is', value: '' }], factorId: null, category: 1, reason: '',
})
