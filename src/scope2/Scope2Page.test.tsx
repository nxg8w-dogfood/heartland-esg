import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Location, Scope2Line } from '../calc/scope2'
import { factors } from '../data/factors'
import type { Ppa } from '../calc/ppa'
import { defaultLocation } from './defaultLocation'
import { Scope2Page } from './Scope2Page'

const year2025 = { start: '2025-01-01', end: '2025-12-31' }
const noop = () => {}
const hq: Location = { ...defaultLocation(), id: 'loc-1', name: 'Hovedkontor' }
const line: Scope2Line = { id: 'l1', locationId: 'loc-1', kind: 'electricity', date: '2025-03-01', kWh: 1000 }

const render = (lines: Scope2Line[], ppas: Ppa[] = []) =>
  renderToStaticMarkup(<Scope2Page period={year2025} factors={factors} locations={[hq]} setLocations={noop} lines={lines} setLines={noop} ppas={ppas} setPpas={noop} />)

describe('power purchase agreements', () => {
  const ppa = (over: Partial<Ppa> = {}): Ppa => ({
    id: 'ppa-1', locationId: 'loc-1', name: 'Vindpark Kriegers Flak',
    from: '2025-01-01', to: '2025-12-31', coveredKWh: 600, factorValue: 0,
    reference: 'PPA-kontrakt', ...over,
  })

  it('says a PPA counts in market-based only', () => {
    const html = render([line])
    expect(html).toContain('Power purchase agreements')
    expect(html).toContain('kun i market-based')
    expect(html).toContain('Location-based er uberørt')
  })

  it('shows what the agreements cover of the period', () => {
    // 600 of the location's 1.000 kWh.
    const html = render([line], [ppa()])
    expect(html).toContain('Vindpark Kriegers Flak')
    expect(html).toContain('Dækker 600 af 1.000 kWh (60,0 %) i perioden.')
  })

  it('says so when more is contracted than used', () => {
    expect(render([line], [ppa({ coveredKWh: 5_000 })])).toContain('aftalt mere, end der er brugt')
  })

  it('says market-based waits when an agreement has no factor', () => {
    expect(render([line], [ppa({ factorValue: null })])).toContain('mangler en faktor, så market-based afventer')
  })
})

describe('The Scope 2 Tilføj linje form', () => {
  it('sits under the locations and their lines', () => {
    const html = render([line])
    expect(html.indexOf('>Tilføj linje</h2>')).toBeGreaterThan(html.indexOf('>Lokationer</h2>'))
  })

  it('is collapsed behind its toggle once there are lines', () => {
    const html = render([line])
    expect(html).toMatch(/<button type="button" class="link" aria-expanded="false" aria-controls="[^"]*-form">Vis formular/)
    expect(html).toMatch(/<form id="[^"]*-form" class="add-line" noValidate="" hidden="">/)
  })

  it('is open from the start when there are no lines yet', () => {
    const html = render([])
    expect(html).toMatch(/aria-controls="[^"]*-form">Skjul formular/)
    expect(html).not.toMatch(/<form id="[^"]*-form"[^>]*hidden/)
  })
})

describe('Scope 2 without lines', () => {
  it('offers no example lines', () => {
    expect(render([])).not.toContain('Indsæt eksempellinjer')
  })
})

describe('a year Energinet has not published (ADR 0049)', () => {
  // Aarhus: the municipal series stops at 2025, so a 2026 line carries 2025 forward instead of
  // flipping to DK1. The page must say so — the figure changes when the declaration lands.
  const aarhus: Location = { ...defaultLocation(), id: 'loc-1', name: 'Aarhus-kontoret', municipalityCode: '751' }
  const in2026: Scope2Line = { id: 'l1', locationId: 'loc-1', kind: 'electricity', date: '2026-03-01', kWh: 1000 }
  const render2026 = (lines: Scope2Line[], locations: Location[] = [aarhus]) =>
    renderToStaticMarkup(
      <Scope2Page period={{ start: '2026-01-01', end: '2026-12-31' }} factors={factors} locations={locations} setLocations={noop} lines={lines} setLines={noop} ppas={[]} setPpas={noop} />,
    )

  it('names the location, the year and the year it borrowed from', () => {
    const html = render2026([in2026])
    expect(html).toContain('<strong>Foreløbig location-based faktor.</strong>')
    expect(html).toContain('Aarhus-kontoret 2026 → Elmiks Aarhus 2025')
  })

  it('marks the location-based total as provisional', () => {
    expect(render2026([in2026])).toContain('Foreløbig — se nedenfor')
  })

  it('repeats it on the line itself', () => {
    expect(render2026([in2026])).toContain('Foreløbig: 2026 bruger 2025')
  })

  it('says nothing for a year the declaration covers', () => {
    const html = renderToStaticMarkup(
      <Scope2Page period={year2025} factors={factors} locations={[aarhus]} setLocations={noop} lines={[{ ...in2026, date: '2025-03-01' }]} setLines={noop} ppas={[]} setPpas={noop} />,
    )
    expect(html).not.toContain('Foreløbig')
  })

  it('says nothing when the line has its own factor, which already wins', () => {
    expect(render2026([{ ...in2026, customFactor: 0.05 }])).not.toContain('Foreløbig: ')
  })
})
