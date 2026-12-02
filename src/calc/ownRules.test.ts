import { describe, expect, it } from 'vitest'
import { builtinRuleBook, classifyLedger, withOwnRules, type OwnPostingRule } from './ledger'

const own = (over: Partial<OwnPostingRule> = {}): OwnPostingRule => ({
  id: 'own-1', priority: 5, searchWord: 'periodisering', appliesTo: null, handling: 'exclude',
  factorCode: null, factorId: null, moveTo: null, reason: 'Periodisering tæller ikke med', approvedOn: '',
  own: true, editedOn: '2026-12-01', rowId: 'row-1', ...over,
})

const posting = (text: string, account = '210003') => ({
  id: 'p1', importId: 'i1', date: '2025-08-01', account, accountName: 'IT, software',
  supplier: '', text, amount: -15498, currency: 'DKK',
})

type Ledger = Parameters<typeof classifyLedger>[0]
const ledger = (over: Partial<Ledger> = {}): Ledger =>
  ({ postings: [], rules: [], manual: {}, ownRules: [], disabledRules: [], ...over })

describe('withOwnRules', () => {
  it('puts an own rule in priority order among the seeded ones', () => {
    const book = withOwnRules(builtinRuleBook, [own({ priority: 0 })])
    expect(book.postingRules[0].id).toBe('own-1')
    expect(book.postingRules.length).toBe(builtinRuleBook.postingRules.length + 1)
    // Still sorted, so firstPostingRule reading the list in order reads it by priority.
    const priorities = book.postingRules.map((r) => r.priority)
    expect([...priorities].sort((a, b) => a - b)).toEqual(priorities)
  })

  it('replaces a seeded rule when the id is the same, rather than adding a second', () => {
    const seeded = builtinRuleBook.postingRules[0]
    const book = withOwnRules(builtinRuleBook, [own({ id: seeded.id, searchWord: 'noget andet' })])
    expect(book.postingRules.filter((r) => r.id === seeded.id)).toHaveLength(1)
    expect(book.postingRules.find((r) => r.id === seeded.id)?.searchWord).toBe('noget andet')
  })

  it('leaves the book alone when there are none', () => {
    expect(withOwnRules(builtinRuleBook, [])).toBe(builtinRuleBook)
  })
})

describe('classifyLedger with own rules', () => {
  it('excludes a posting its own rule catches', () => {
    // Line's case: 210003 is an included account, so without a rule the accrual would count.
    const without = classifyLedger(ledger({ postings: [posting('Coupa Treasury, periodisering august')] }))
    expect(without[0].status).toBe('included')

    const [c] = classifyLedger(ledger({
      postings: [posting('Coupa Treasury, periodisering august')],
      ownRules: [own()],
    }))
    expect({ status: c.status, hit: c.hit.kind }).toEqual({ status: 'excluded', hit: 'posting' })
    expect(c.hit.kind === 'posting' && c.hit.rule.own).toBe(true)
  })

  it('matches the search word exactly as written, like the seeded rules', () => {
    const [c] = classifyLedger(ledger({
      postings: [posting('Coupa Treasury, PERIODISERING august')],
      ownRules: [own()],
    }))
    expect(c.status).toBe('included')
  })

  it('only applies to the category it is scoped to', () => {
    const scoped = own({ appliesTo: 6 })
    const [c] = classifyLedger(ledger({ postings: [posting('Coupa Treasury, periodisering august')], ownRules: [scoped] }))
    expect(c.status).toBe('included')
  })

  it('can move a posting to another category instead of excluding it', () => {
    const [c] = classifyLedger(ledger({
      postings: [posting('Coupa Treasury, periodisering august')],
      ownRules: [own({ handling: 'include', moveTo: 2 })],
    }))
    expect({ status: c.status, category: c.category }).toEqual({ status: 'included', category: 2 })
  })

  it('never beats an exception or a manual action, which still come first', () => {
    const p = posting('Coupa Treasury, periodisering august')
    const [c] = classifyLedger(ledger({
      postings: [p],
      ownRules: [own()],
      manual: { p1: { postingId: 'p1', type: 'tag', factorId: 'f-exio-obs-dk', category: 1, reason: 'Manuelt' } },
    }))
    expect({ status: c.status, hit: c.hit.kind }).toEqual({ status: 'included', hit: 'manual' })
  })

  it('never runs on an account that is excluded or untagged', () => {
    // 960006 Købsmoms is include:false, decided before any posting rule is consulted.
    const [c] = classifyLedger(ledger({
      postings: [posting('Coupa Treasury, periodisering august', '960006')],
      ownRules: [own({ handling: 'include' })],
    }))
    expect({ status: c.status, hit: c.hit.kind }).toEqual({ status: 'excluded', hit: 'account' })
  })
})
