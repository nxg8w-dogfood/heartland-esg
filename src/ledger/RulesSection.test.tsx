import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { factors } from '../data/factors'
import { accountRules, postingRules } from '../data/scope3Rules'
import { classifyLedger, type Rule } from '../calc/ledger'
import { emptyLedger, type LedgerState } from './state'
import { ExceptionsSection, RuleEditor, StandardRulesSection } from './RulesSection'

const noop = () => {}

const standard = (ledger: LedgerState) =>
  renderToStaticMarkup(<StandardRulesSection ledger={ledger} setLedger={noop} classified={classifyLedger(ledger)} factors={factors} />)
const exceptions = (ledger: LedgerState) =>
  renderToStaticMarkup(<ExceptionsSection ledger={ledger} setLedger={noop} classified={classifyLedger(ledger)} factors={factors} />)

/** The table row whose header cell starts with `label`. */
function row(html: string, label: string): string {
  const start = html.indexOf(`<th scope="row">${label}`)
  expect(start).toBeGreaterThan(-1)
  return html.slice(start, html.indexOf('</tr>', start))
}

const exception: Rule = {
  id: 'u1', name: 'Kantine', type: 'exclude', active: true, conditions: [{ id: 'c', field: 'supplier', operator: 'contains', value: 'Kantinen' }],
  factorId: null, category: 1, reason: 'Intern',
}

describe('Kontoplan → Undtagelser', () => {
  it('lists exceptions in a table, each with an edit button', () => {
    const html = exceptions({ ...emptyLedger, rules: [exception] })
    expect(html).toContain('<h2 id="exceptions-heading">Undtagelser</h2>')
    expect(row(html, 'Kantine')).toContain('Leverandør indeholder «Kantinen»')
    expect(row(html, 'Kantine')).toContain('Rediger<span class="visually-hidden"> Kantine</span>')
  })

  it('can be filtered by text, handling, category and status', () => {
    const html = exceptions({ ...emptyLedger, rules: [exception] })
    expect(html).toContain('role="search" aria-label="Filtrer undtagelser"')
    expect(html).toMatch(/<label for="[^"]+-handling">Handling<\/label>/)
    expect(html).toMatch(/<label for="[^"]+-category">Kategori<\/label>/)
    expect(html).toContain('<option value="inactive">Inaktive</option>')
    expect(html).toContain('1 undtagelse.')
  })

  it('has no filters before there is anything to filter', () => {
    const html = exceptions(emptyLedger)
    expect(html).toContain('Ingen undtagelser endnu.')
    expect(html).not.toContain('role="search"')
  })
})

describe('the exception editor', () => {
  const posting = { id: 'p1', importId: 'i', date: '2025-01-01', account: '6300', accountName: 'Kantine', supplier: 'Kantinen ApS', text: 'Frokost', amount: 1, currency: 'DKK' }
  const html = renderToStaticMarkup(<RuleEditor rule={exception} title="Ny undtagelse" postings={[posting]} factors={factors} onSave={noop} onCancel={noop} />)

  it('saves with Gem and leaves the rule as it was with Annullér', () => {
    expect(html).toContain('<button type="submit">Gem</button>')
    expect(html).toContain('>Annullér</button>')
  })

  it('says how many postings the rule as edited matches', () => {
    expect(html).toContain('1 postering passer')
  })
})

describe('Kontoplan → Regler', () => {
  it('offers to switch every approved rule off, never to edit it, and filters', () => {
    const html = standard(emptyLedger)
    expect(html).toContain(`Posteringsregler (${postingRules.length})</h2>`)
    // An approved rule is immutable (ADR 0046): on or off, with no editor.
    expect(html.match(/>Slå fra<span class="visually-hidden"> R\d+</g)).toHaveLength(postingRules.length)
    expect(html.match(/>Rediger<span class="visually-hidden"> R\d+</g)).toBeNull()
    expect(html).toContain('aria-label="Filtrer posteringsregler"')
    expect(html).toContain('<option value="own">Egne regler</option>')
    expect(html).toContain('aria-label="Filtrer kontoregler"')
    expect(html).toContain(`Kontoregler (${accountRules.length})</h2>`)
  })

  it('shows an approved rule that is switched off, and leaves the others alone', () => {
    const html = standard({ ...emptyLedger, disabledRules: [{ id: 'off-R33', ruleId: 'R33', reason: 'Gælder ikke os', editedOn: '2026-11-13' }] })
    expect(html).toContain(`Posteringsregler (${postingRules.length}, 1 slået fra)</h2>`)
    const r = row(html, 'R33')
    expect(r).toContain('Slået fra 13.11.2026 · Gælder ikke os')
    // A switched-off rule decides nothing, so it has no hit count and offers to come back on.
    expect(r).toContain('Slå til')
    expect(row(html, 'R34')).toContain('Godkendt')
    expect(row(html, 'R34')).toContain('Slå fra')
  })
})
