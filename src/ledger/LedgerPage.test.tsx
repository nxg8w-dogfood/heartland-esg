import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { factors } from '../data/factors'
import type { Posting } from '../calc/ledger'
import { LedgerPage } from './LedgerPage'
import { emptyLedger, type LedgerState } from './state'
import type { LedgerSubpageId } from './subpages'

const posting = (id: string, text: string): Posting => ({
  id, importId: 'i1', date: '2025-02-05', account: '6200', accountName: 'Software', supplier: 'Microsoft Ireland', text, amount: 100, currency: 'DKK',
})

const render = (postings: Posting[], subpage?: LedgerSubpageId, ledger: LedgerState = emptyLedger) =>
  renderToStaticMarkup(<LedgerPage ledger={{ ...ledger, postings }} setLedger={() => {}} factors={factors} subpage={subpage} />)

describe('LedgerPage sub-pages', () => {
  it('links Posteringer, Regler and Undtagelser, marking the one shown', () => {
    const html = render([], 'regler')
    expect(html).toContain('<nav aria-label="Kontoplan" class="subnav">')
    expect(html).toContain('<a href="#/kontoplan">Posteringer</a>')
    expect(html).toContain('<a href="#/kontoplan/regler" aria-current="page">Regler</a>')
    expect(html).toContain('<a href="#/kontoplan/undtagelser">Undtagelser</a>')
  })

  it('keeps importing on its own tab, away from the posting list', () => {
    // The file chooser and the past imports used to sit above the postings and push them down the
    // page on every visit, though a file is imported a few times a year.
    expect(render([], 'import')).toContain('Importer posteringer')
    expect(render([])).not.toContain('Importer posteringer')
    expect(render([], 'regler')).not.toContain('Importer posteringer')
    expect(render([], 'regler')).toContain('Posteringsregler')
    expect(render([], 'undtagelser')).toContain('Ingen undtagelser endnu.')
    expect(render([], 'undtagelser')).not.toContain('Posteringsregler')
  })

  it('counts the exceptions in their tab', () => {
    const rule = { id: 'u', name: 'X', type: 'exclude' as const, active: true, conditions: [], factorId: null, category: 1, reason: '' }
    expect(render([], 'posteringer', { ...emptyLedger, rules: [rule] })).toContain('Undtagelser (1)</a>')
  })

  it('has only included and excluded tiles, plus untagged', () => {
    const html = render([posting('p1', 'x')])
    expect(html).toContain('<dt>Medtaget</dt>')
    expect(html).toContain('<dt>Udeladt</dt>')
    expect(html).not.toContain('Til review')
    expect(html).not.toContain('<dt>Afventer</dt>')
  })
})

describe('LedgerPage postings', () => {
  it('offers to create a rule from a posting text', () => {
    const html = render([posting('p1', 'Microsoft 365, år')])
    expect(html).toContain('Opret regel<span class="visually-hidden">: posteringstekst indeholder Microsoft 365, år</span>')
  })

  it('offers no rule for a posting without text', () => {
    expect(render([posting('p1', '  ')])).not.toContain('Opret regel')
  })

  it('tags manually through the factor search instead of a long list', () => {
    const html = render([posting('p1', 'x')])
    expect(html).toContain('<option value="search">Tag med faktor…</option>')
    expect(html).not.toContain('>Tag: ')
  })
})

describe('a posting left out by hand', () => {
  // 210003 is an included account, so without an action the row shows its category and factor.
  const onAccount = (id: string): Posting => ({ ...posting(id, 'Coupa Treasury'), account: '210003', accountName: 'IT, software' })

  it('keeps no trace of the rule that applied until it was excluded', () => {
    const p = onAccount('p1')
    const before = render([p])
    expect(before).toContain('kategori 1')

    const after = render([p], undefined, {
      ...emptyLedger,
      manual: { p1: { postingId: 'p1', type: 'exclude', factorId: null, category: null, reason: 'Manuelt ekskluderet' } },
    })
    // The category and factor the account rule gave are no longer in force, so they are gone.
    expect(after).toContain('Udeladt')
    expect(after).not.toContain('kategori 1')
    expect(after).not.toContain('Computer and Related Services')
  })

  it('still offers to put it back under the rules', () => {
    const html = render([onAccount('p1')], undefined, {
      ...emptyLedger,
      manual: { p1: { postingId: 'p1', type: 'exclude', factorId: null, category: null, reason: 'Manuelt ekskluderet' } },
    })
    expect(html).toContain('Følg reglerne')
  })
})

describe('picking several postings at once', () => {
  it('offers a tick box per posting and one for everything the filters leave', () => {
    const html = render([posting('p1', 'Microsoft 365'), posting('p2', 'Coupa Treasury')])
    expect(html).toContain('Vælg alle 2 posteringer, der passer på filtrene')
    expect(html).toContain('Vælg postering 6200, 05.02.2025, Microsoft 365')
    expect(html).toContain('Vælg postering 6200, 05.02.2025, Coupa Treasury')
    expect(html.match(/type="checkbox"/g)?.length).toBeGreaterThanOrEqual(3)
  })

  it('shows no bulk actions until something is picked', () => {
    const html = render([posting('p1', 'Microsoft 365')])
    expect(html).not.toContain('Handlinger for de valgte posteringer')
    expect(html).not.toContain('valgt</p>')
  })
})
