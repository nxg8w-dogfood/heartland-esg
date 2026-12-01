import { describe, expect, it } from 'vitest'
import { awaitingCount, awaitsFactor, factorValues } from './awaitsFactor'
import { classify, ledgerSummary, type ClassifiedPosting, type Rule } from './ledger'

const values = factorValues([
  { id: 'f-ok', value: 0.1272 },
  { id: 'f-blank', value: null },
])

const posting = (id: string, text: string) => ({
  id, importId: 'i1', date: '2025-08-01', account: '210003', accountName: 'IT, software',
  supplier: '', text, amount: -15498, currency: 'DKK',
})

const tagRule = (factorId: string | null): Rule => ({
  id: 'r1', name: 'Posteringstekst: Coupa Treasury, periodisering', type: 'tag', active: true,
  conditions: [{ id: 'c1', field: 'text', operator: 'contains', value: 'periodisering' }],
  factorId, category: 1, reason: 'Periodisering',
})

const classified = (rule: Rule, text = 'Coupa Treasury, periodisering august') =>
  classify(posting('p1', text), [rule], new Map())

describe('awaitsFactor', () => {
  it('catches the posting a tag exception included without choosing a factor', () => {
    // Line, 2026-12-01: these read as "Medtaget" on Kontoplan while Scope 3.1 says the factor is
    // missing, so they count nowhere and no filter finds them.
    const c = classified(tagRule(null))
    expect(c.status).toBe('included')
    expect(c.factorId).toBeNull()
    expect(awaitsFactor(c, values)).toBe(true)
  })

  it('catches a factor that is in the table but still awaiting its value', () => {
    expect(awaitsFactor(classified(tagRule('f-blank')), values)).toBe(true)
  })

  it('catches a factor that is no longer in the table at all', () => {
    expect(awaitsFactor(classified(tagRule('f-gone')), values)).toBe(true)
  })

  it('leaves a posting with a usable factor alone', () => {
    expect(awaitsFactor(classified(tagRule('f-ok')), values)).toBe(false)
  })

  it('is not about excluded or untagged postings, which are already decided', () => {
    const excluded = classify(posting('p2', 'Coupa Treasury, periodisering august'), [{ ...tagRule(null), type: 'exclude' }], new Map())
    expect(excluded.status).toBe('excluded')
    expect(awaitsFactor(excluded, values)).toBe(false)

    const untagged = classify({ ...posting('p3', 'Ukendt konto'), account: '999999' }, [], new Map())
    expect(untagged.status).toBe('untagged')
    expect(awaitsFactor(untagged, values)).toBe(false)
  })
})

describe('awaitingCount', () => {
  it('counts only the included postings that cannot be calculated', () => {
    const cs: ClassifiedPosting[] = [
      classified(tagRule(null)),
      classified(tagRule('f-blank')),
      classified(tagRule('f-ok')),
    ]
    expect(awaitingCount(cs, values)).toBe(2)
    // The status counts are untouched: this is a note on Medtaget, not a fourth status.
    expect(ledgerSummary(cs).included).toBe(3)
  })

  it('is 0 when every included posting has a factor', () => {
    expect(awaitingCount([classified(tagRule('f-ok'))], values)).toBe(0)
  })
})
