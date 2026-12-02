import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { category15, type Investment } from '../calc/investments'
import { appRates } from '../calc/exchangeRates'
import { factors } from '../data/factors'
import { InvestmentsSection } from './InvestmentsSection'
import type { Cat15TabId } from './subpages'

// Heartland's fiscal year; the holdings are dated on its last day, as the import dates them.
const period = { start: '2025-08-01', end: '2026-07-31' }
const holding = (patch: Partial<Investment>): Investment => ({
  id: 'inv-1', date: '2026-07-31', company: 'Delejet ApS', ownershipPct: 40, accountingMethod: 'Other investments',
  climateMethod: 'Investment-specific method', dataSource: 'Koncernsystem, July 2026', basis: 'CO2e', totalKgCO2e: 1_000_000,
  revenueDKK: null, revenueLocal: null, localCurrency: 'DKK', rateLocalToDKK: null, investmentDKK: null, factorKgPerEUR: null, factorSource: '', country: '',
  ...patch,
})

const render = (investments: Investment[], tab: Cat15TabId = 'investeringer') => renderToStaticMarkup(
  <InvestmentsSection cat15={category15(investments, appRates, period, factors)} investments={investments} setInvestments={() => {}} period={period} factors={factors} tab={tab} />,
)

/** The Import tab, where the file chooser and the list of past imports now live. */
const renderImport = (investments: Investment[]) => render(investments, 'import')
// 1.000.000 EUR at the ECB's 7,4752 DKK per EUR on 31.07.2026, the holdings' date
const onRevenue = (patch: Partial<Investment> = {}) => holding({ basis: 'Revenue', totalKgCO2e: null, revenueDKK: 7_475_200, ...patch })
const onAmount = (patch: Partial<Investment> = {}) => holding({ basis: 'Investment', totalKgCO2e: null, investmentDKK: 7_475_200, ...patch })

describe('InvestmentsSection', () => {
  it('folds each holding to one line with its name, year, ownership and tCO2e at the right, in bold', () => {
    const html = render([holding({})])
    expect(html).toContain('<details class="card investment-details">')
    expect(html).toMatch(/<summary><span class="investment-name">Delejet ApS<\/span><span class="muted"> · 2025\/26 · 40,00 %<\/span><span class="investment-status"> · Ikke færdig<\/span><strong class="investment-value">400,000 tCO2e<\/strong><\/summary>/)
  })

  it('shows no value on the folded line while something is missing', () => {
    expect(render([onRevenue()])).not.toContain('investment-value')
  })

  it('shows an imported holding’s OrganizationID and business area', () => {
    expect(render([holding({ organizationId: '401_464', businessArea: 'Apparel' })])).toContain('<p class="muted">OrganizationID 401_464 · Forretningsområde: Apparel</p>')
    expect(render([holding({})])).not.toContain('Forretningsområde:')
  })

  it('says in the folded line what is missing', () => {
    expect(render([onRevenue()])).toMatch(/<summary>.*· Faktor mangler — tæller ikke med<\/span><span class="investment-status"> · Ikke færdig<\/span><\/summary>/)
  })

  it('offers the factor search, and a factor of its own', () => {
    const html = render([onRevenue()])
    expect(html).toMatch(/class="factor-search-button"[^>]*>Egen faktor<\/button>/)
    expect(html).toContain('Egen faktor (kg CO2e pr. EUR)')
  })

  it('names a chosen factor with its value per EUR', () => {
    expect(render([onRevenue({ factorId: 'f-exio-obs-se' })])).toMatch(/class="factor-search-button"[^>]*>Other business services \(Sverige\) · 0,0768 kg CO2e\/EUR<\/button>/)
  })

  it('counts with the chosen factor, and points to the Faktorer page when its value is missing', () => {
    // 7.475.200 DKK = 1.000.000 EUR × 0,0768 × 40 % = 30,72 t for the whole year
    expect(render([onRevenue({ factorId: 'f-exio-obs-se' })])).toContain('<strong class="investment-value">30,720 tCO2e</strong></summary>')
    const missing = render([onRevenue({ factorId: 'f-exio-computer' })])
    expect(missing).toContain('· Faktorens værdi mangler — tæller ikke med</span>')
    expect(missing).toContain('Faktorens værdi mangler — angiv den på Faktorer-siden')
  })

  it('offers one factor for every estimated holding without one', () => {
    const html = render([onRevenue({ id: 'a' }), onRevenue({ id: 'b' }), onRevenue({ id: 'c', factorId: 'f-exio-obs-se' }), holding({ id: 'd' }), onAmount({ id: 'e' })])
    expect(html).toContain('Faktor til investeringer uden faktor')
    expect(html).toContain('Brug på 3 investeringer')
    expect(render([holding({})])).not.toContain('Faktor til investeringer uden faktor')
  })

  it('counts a company bought during the year from the day it was bought', () => {
    // 01.02.2026–31.07.2026 is 181 of 365 days: 400 t × 181/365 = 198,356 t
    const html = render([holding({ ownedFrom: '2026-02-01' })])
    expect(html).toContain('Ejet fra<span class="optional"> (hvis købt i de 12 mdr.)</span>')
    expect(html).toContain('type="date" min="2025-08-01" max="2026-07-31" value="2026-02-01"')
    expect(html).toMatch(/<summary>.* · 2025\/26 · købt 01\.02\.2026 · 40,00 %<\/span><span class="investment-status"> · Ikke færdig<\/span><strong class="investment-value">198,356 tCO2e<\/strong><\/summary>/)
    expect(html).toContain('· ejet 01.02.2026–31.07.2026 · 49,6 % af de 12 måneder ejet og i perioden')
  })

  it('says when the owned dates leave none of the 12 months', () => {
    expect(render([holding({ ownedFrom: '2026-05-01', ownedTo: '2026-04-30' })]))
      .toContain('· Ejet fra/til passer ikke med de 12 måneder — tæller ikke med</span></summary>')
  })

  it('opens a new, empty holding so it can be filled in', () => {
    expect(render([holding({ company: '' })])).toContain('<details class="card investment-details" open="">')
  })
})

describe('a holding on the investment amount', () => {
  it('takes the amount and a factor, and counts amount × factor without the ownership share', () => {
    // 7.475.200 DKK = 1.000.000 EUR × 0,0768 = 76,8 t
    const html = render([onAmount({ factorId: 'f-exio-obs-se' })])
    expect(html).toContain('<option value="Investment" selected="">Investeringsbeløb × faktor</option>')
    expect(html).toContain('Investeringsbeløb (DKK)')
    expect(html).toContain('Investeret 1.000.000 EUR · Kurs 7,4752 DKK pr. EUR (ECB-referencekurs 31.07.2026) · ')
    expect(html).toContain('<strong class="investment-value">76,800 tCO2e</strong></summary>')
  })

  it('says what is missing', () => {
    expect(render([onAmount({ investmentDKK: null })])).toContain('· Investeringsbeløb mangler — tæller ikke med</span>')
    expect(render([onAmount({ investmentDKK: -1 })])).toContain('· Investeringsbeløbet er negativt — tæller ikke med</span>')
    expect(render([onAmount()])).toContain('· Faktor mangler — tæller ikke med</span>')
  })
})

describe('Imported data', () => {
  const imported = [holding({}), holding({ id: 'inv-2', company: 'Andet ApS' }), holding({ id: 'inv-3', dataSource: 'Årsrapport' })]

  it('lists each import with a button that deletes it', () => {
    const html = renderImport(imported)
    expect(html).toContain('<strong>July 2026</strong> fra koncernsystemet · 2 investeringer')
    expect(html).toContain('Slet<span class="visually-hidden"> importen July 2026</span></button>')
  })

  it('is left out when nothing was imported', () => {
    expect(renderImport([holding({ dataSource: 'Årsrapport' })])).not.toContain('Importerede data')
  })

  it('sits on the Import tab, not above the investments', () => {
    // The whole point of the tab: the file chooser and the past imports no longer push the
    // investment cards down the page.
    const investments = render(imported)
    expect(investments).not.toContain('Importerede data')
    expect(investments).not.toContain('Importér fra koncernsystemet')
    expect(renderImport(imported)).toContain('<summary>Importér fra koncernsystemet</summary>')
  })

  it('counts the imports on the tab, so a past import shows without opening it', () => {
    expect(render(imported)).toContain('Import (1)')
    expect(render([holding({ dataSource: 'Årsrapport' })])).toContain('>Import</a>')
  })

  it('shows the investments and the New investment button only on their own tab', () => {
    expect(render(imported)).toContain('Ny investering')
    expect(renderImport(imported)).not.toContain('Ny investering')
    expect(renderImport(imported)).not.toContain('investment-details')
  })
})

describe('a holding left out or marked complete (ADR 0038)', () => {
  it('can be left out with a reason, and then counts nothing', () => {
    const html = render([onRevenue({ revenueDKK: 1_000_000, factorKgPerEUR: 0.1, excluded: true, excludedReason: 'Solgt' })])
    expect(html).toContain('<span class="muted"> · Medtages ikke: Solgt</span>')
    expect(html).not.toContain('investment-value')
    expect(html).toContain('<legend>Medtagelse og status</legend>')
  })

  it('asks for the reason a holding is left out', () => {
    expect(render([onRevenue({ excluded: true })])).toContain('Angiv, hvorfor investeringen ikke medtages.')
  })

  it('can be marked complete only when nothing is missing', () => {
    const missing = render([onRevenue()])
    expect(missing).toMatch(/<input type="checkbox" disabled="" aria-describedby="[^"]+"\/>Beregningen er færdig/)
    expect(missing).toContain('Kan markeres færdig, når der ikke mangler data.')
    const done = render([onRevenue({ revenueDKK: 1_000_000, factorKgPerEUR: 0.1, complete: true })])
    expect(done).toContain('<span class="investment-status done"> · Færdig</span>')
    expect(done).toContain('Alle 1 investeringer er markeret færdige.')
  })

  it('says a holding on revenue without revenue is missing it', () => {
    expect(render([onRevenue({ revenueDKK: 0, factorKgPerEUR: 0.1 })])).toContain('· Omsætning mangler — tæller ikke med</span>')
  })

  it('shows the largest emitters with their share of category 15', () => {
    const html = render([holding({ id: 'a', company: 'Stor A/S', totalKgCO2e: 3_000_000 }), holding({ id: 'b', company: 'Lille ApS', totalKgCO2e: 1_000_000 })])
    expect(html).toContain('Største udledere')
    expect(html.indexOf('Stor A/S')).toBeLessThan(html.indexOf('Lille ApS'))
    expect(html).toContain('75,0 %')
  })

  it('offers a search and a sort when there is more than one holding', () => {
    expect(render([holding({ id: 'a' }), holding({ id: 'b' })])).toContain('Søg investering')
    expect(render([holding({})])).not.toContain('Søg investering')
  })

  it("shows the OrganizationID on the folded line, and last year's emissions with the details on hover", () => {
    const before = holding({ id: 'y25', date: '2025-07-31', organizationId: '401', totalKgCO2e: 500_000 })
    const html = render([before, holding({ id: 'y26', organizationId: '401' })])
    expect(html).toContain(' · 401')
    expect(html).toMatch(/class="muted last-year" title="Sidste år \([^"]*\): 200,000 t · ejerandel 40,00 %"/)
  })
})

describe('grouping by how far each holding has got', () => {
  // Line has 79 holdings imported from the group system; the unfinished ones were scattered
  // among them, and the only way to find one was to scroll.
  const many = () => [
    holding({ id: 'a', company: 'Færdig A/S', complete: true }),
    onRevenue({ id: 'b', company: 'Mangler ApS', revenueDKK: null }),
    holding({ id: 'c', company: 'Klar ApS' }),
    holding({ id: 'd', company: 'Udeladt ApS', excluded: true, excludedReason: 'Solgt' }),
  ]

  it('heads each stage with its count, unfinished first', () => {
    const html = render(many())
    const at = (s: string) => html.indexOf(s)
    expect(html).toContain('Mangler data (1)')
    expect(html).toContain('Klar til at markeres færdig (1)')
    expect(html).toContain('Færdig (1)')
    expect(html).toContain('Udeladt (1)')
    expect(at('Mangler data (1)')).toBeLessThan(at('Klar til at markeres færdig (1)'))
    expect(at('Klar til at markeres færdig (1)')).toBeLessThan(at('Færdig (1)'))
  })

  it('offers to turn the grouping off', () => {
    expect(render(many())).toContain('>Gruppér</label>')
    expect(render(many())).toContain('Efter hvor langt de er')
  })

  it('leaves a single holding ungrouped, with no controls at all', () => {
    const html = render([holding({})])
    expect(html).not.toContain('Gruppér')
    expect(html).not.toContain('Mangler data (')
  })
})
