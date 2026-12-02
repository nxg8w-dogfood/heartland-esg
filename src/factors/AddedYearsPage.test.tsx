import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { factors } from '../data/factors'
import { municipalityGridFamily } from '../data/municipalityGridFactors'
import { factorsHref, factorsSubpageFromHash } from './subpages'
import { AddedYearsPage } from './AddedYearsPage'
import type { AddedFactorYear } from '../calc/factorYears'

const aarhus = municipalityGridFamily('751')
const added: AddedFactorYear[] = [{ id: 'a1', family: aarhus, year: 2026, value: 0.0712, source: 'Elmiks årsdeklaration 2026' }]
const render = (rows: AddedFactorYear[] = []) =>
  renderToStaticMarkup(<AddedYearsPage factors={factors} added={rows} setAdded={() => {}} />)

describe('Tilføjede år', () => {
  it('has its own address under Faktorer', () => {
    expect(factorsHref('tilfoejede-aar')).toBe('#/faktorer/tilfoejede-aar')
    expect(factorsSubpageFromHash('#/faktorer/tilfoejede-aar')).toBe('tilfoejede-aar')
  })

  it('offers the families a year can join, named after the series', () => {
    const html = render()
    expect(html).toContain(`value="${aarhus}"`)
    expect(html).toMatch(/Elmiks Aarhus|Aarhus/)
  })

  it('shows a year that was added, with its value and source', () => {
    const html = render(added)
    expect(html).toContain('2026')
    expect(html).toContain('Elmiks årsdeklaration 2026')
  })

  it('says a year without a source is missing one, rather than showing nothing', () => {
    expect(render([{ ...added[0], source: '' }])).toContain('Mangler kilde')
  })

  it('sends the reader to the built-in table for a factor that already has a value', () => {
    expect(render()).toContain('Indbygget tabel')
  })
})
