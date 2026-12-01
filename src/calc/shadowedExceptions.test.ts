import { describe, expect, it } from 'vitest'
import { shadowedExceptions } from './shadowedExceptions'
import type { Posting, Rule } from './ledger'

const posting = (id: string, text: string, account = '210003'): Posting => ({
  id, importId: 'i1', date: '2025-08-01', account, accountName: 'IT, software', supplier: '', text, amount: -100, currency: 'DKK',
})

const rule = (id: string, type: 'tag' | 'exclude', value: string, extra: Partial<Rule> = {}): Rule => ({
  id, name: id, type, active: true,
  conditions: [{ id: `c-${id}`, field: 'text', operator: 'contains', value }],
  factorId: null, category: 1, reason: '', ...extra,
})

const coupa = posting('p1', 'Coupa Treasury, periodisering august')
const coupaInvoice = posting('p2', 'Coupa Treasury, faktura august')

describe('shadowedExceptions', () => {
  it('names the earlier exception that always wins', () => {
    // The broad "Coupa" rule was written first, so the narrower "periodisering" rule it was meant
    // to defer to never decides anything. It looks fine on the page and hits 0 postings.
    const broad = rule('bred', 'tag', 'Coupa')
    const narrow = rule('praecis', 'exclude', 'periodisering')
    expect([...shadowedExceptions([broad, narrow], [coupa, coupaInvoice])]).toEqual([['praecis', 'bred']])
  })

  it('reports nothing once the narrower one is moved up', () => {
    const broad = rule('bred', 'tag', 'Coupa')
    const narrow = rule('praecis', 'exclude', 'periodisering')
    expect(shadowedExceptions([narrow, broad], [coupa, coupaInvoice]).size).toBe(0)
  })

  it('leaves alone a rule that decides at least one posting', () => {
    // "periodisering" takes p1; "Coupa" still takes p2, so neither is shadowed.
    const narrow = rule('praecis', 'exclude', 'periodisering')
    const broad = rule('bred', 'tag', 'Coupa')
    expect(shadowedExceptions([narrow, broad], [coupa, coupaInvoice]).size).toBe(0)
  })

  it('does not call a rule shadowed when it simply matches nothing', () => {
    // Unused is not the same as shadowed, and the hit count already shows unused.
    const broad = rule('bred', 'tag', 'Coupa')
    const other = rule('andet', 'exclude', 'Bloomberg')
    expect(shadowedExceptions([broad, other], [coupa]).size).toBe(0)
  })

  it('ignores inactive rules and rules with no condition filled in', () => {
    const inactive = rule('inaktiv', 'tag', 'Coupa', { active: false })
    const blank = rule('tom', 'tag', '')
    const narrow = rule('praecis', 'exclude', 'periodisering')
    expect(shadowedExceptions([inactive, blank, narrow], [coupa]).size).toBe(0)
  })

  it('blames the first rule that beat it, not the last', () => {
    const first = rule('foerste', 'tag', 'Coupa')
    const second = rule('anden', 'tag', 'Treasury')
    const third = rule('tredje', 'exclude', 'periodisering')
    const out = shadowedExceptions([first, second, third], [coupa])
    expect(out.get('anden')).toBe('foerste')
    expect(out.get('tredje')).toBe('foerste')
  })

  it('is empty with fewer than two usable rules, or no postings', () => {
    expect(shadowedExceptions([rule('a', 'tag', 'Coupa')], [coupa]).size).toBe(0)
    expect(shadowedExceptions([rule('a', 'tag', 'Coupa'), rule('b', 'tag', 'Coupa')], []).size).toBe(0)
  })
})
