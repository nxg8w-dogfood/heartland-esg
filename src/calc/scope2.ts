// Scope 2: purchased electricity and district heating, per location, with dual reporting
// (GHG Protocol Scope 2 Guidance). Ported from the original app.
//
// Electricity is reported twice:
//  - location-based: the grid mix valid on the line's date (e.g. Energistyrelsen 2024 or 2025)
//  - market-based: the location's contractual instrument (PPA, guarantee of origin or residual mix)
// District heating uses one factor and counts the same in both totals.

import type { Factor } from '../data/factors'
import { municipality, type PriceArea } from '../data/municipalities'
import { municipalityGridFamily } from '../data/municipalityGridFactors'
import { periodShare, type Period } from './dates'
import { factorSegments } from './factorSegments'
import { findFactor } from './findFactor'
import { noCoverage, ppaCoverage, type Coverage, type Ppa } from './ppa'

export const marketInstruments = [
  { id: 'ppa', label: 'PPA', factorId: 'f-s2-el-ppa' },
  { id: 'oprindelsesgaranti', label: 'Oprindelsesgaranti', factorId: 'f-s2-el-go' },
  { id: 'residualmiks', label: 'Residualmiks', factorId: 'f-s2-el-residual' },
] as const

export type MarketInstrumentId = (typeof marketInstruments)[number]['id']

export const heatingFactors = [
  { id: 'f-s2-fjernvarme-beis', label: 'BEIS-fallback' },
  { id: 'f-s2-fjernvarme-lokal', label: 'Lokal leverandørfaktor' },
] as const

export type HeatingFactorId = (typeof heatingFactors)[number]['id']

const BEIS_HEATING = 'f-s2-fjernvarme-beis'

export type Location = {
  id: string
  name: string
  /** Statistics Denmark municipality code; decides the price area (DK1/DK2) and so the grid mix */
  municipalityCode?: string | null
  /** Factor family for the location-based grid mix. Follows the municipality when one is set. */
  gridFamily: string
  marketInstrument: MarketInstrumentId
  heatingFactorId: HeatingFactorId
  /**
   * Our share of the building's district heating, in percent, when the heat meter also covers
   * tenants without their own meter (usually our m² over the building's m²). Missing means 100.
   */
  heatingSharePercent?: number | null
}

export type Scope2Kind = 'electricity' | 'heating'

export type Scope2Line = {
  id: string
  locationId: string
  kind: Scope2Kind
  date: string
  dateTo?: string | null
  kWh: number | null
  /** kg CO2e/kWh; for electricity it replaces the location-based factor only */
  customFactor?: number | null
  description?: string
}

/** A year calculated with an earlier year's published factor, because this year's is not out. */
export type CarriedYear = { year: number; factor: Factor }

export type Scope2LineResult = {
  line: Scope2Line
  share: number
  /** Fraction of the metered kWh that is ours: the location's heating share; 1 for electricity */
  buildingShare: number
  /** kWh inside the period, after the building share */
  kWh: number
  /** For a line split across factor years: the factor covering most of it */
  locationFactor: Factor | null
  /** For a split line: the kWh-weighted average of its parts */
  locationValue: number | null
  /** Location-based parts when a line spans more than one grid-mix year; one entry otherwise */
  locationParts: { factor: Factor | null; kWh: number; t: number }[]
  /** For a split line: the factor covering most of it */
  marketFactor: Factor | null
  /** For a split line: the kWh-weighted average of its parts */
  marketValue: number | null
  /** Market-based parts when the instrument's factor changes during the line (e.g. the yearly residual mix) */
  marketParts: { factor: Factor | null; kWh: number; t: number }[]
  /** kWh a power purchase agreement covers, and what that part contributes (market-based only) */
  ppaKWh: number
  ppaT: number
  locationT: number
  marketT: number
  /** The market-based figure can't be calculated yet: its factor has no value */
  pendingMarket: boolean
  /**
   * Years the publisher has not reached yet, calculated with the series' last published year
   * instead (docs/adr/0049). Never silent: the page says so, because the figure will change when
   * the real declaration is published.
   */
  carriedYears: CarriedYear[]
  /** Deliberate difference from the original: a quantity or factor that isn't a number */
  invalid: boolean
  warning: string | null
}

export type LocationSummary = {
  location: Location
  electricity: Scope2LineResult[]
  heating: Scope2LineResult[]
  electricityKWh: number
  heatingKWh: number
  electricityLocationT: number
  electricityMarketT: number
  heatingT: number
  locationTotal: number
  marketTotal: number
  pendingMarket: boolean
  /** A heating line's factor has no value. The original shows this per line only. */
  pendingHeating: boolean
  /** What the location's power purchase agreements cover in the period (ADR 0048) */
  coverage: Coverage
}

export type Scope2Summary = {
  locations: LocationSummary[]
  electricityKWh: number
  heatingKWh: number
  electricityLocationT: number
  electricityMarketT: number
  heatingT: number
  locationTotal: number
  marketTotal: number
  pendingMarket: boolean
  pendingHeating: boolean
  invalidCount: number
  /** kg CO2e/kWh across all electricity, location-based; 0 without electricity */
  averageGridFactor: number
  /**
   * Locations calculated with an earlier year's published grid mix, one entry per location and
   * year. The page states these outright: the figures change when the declaration is published.
   */
  carried: { location: Location; year: number; factor: Factor }[]
}

const finiteOrZero = (n: number | null | undefined): number =>
  typeof n === 'number' && Number.isFinite(n) ? n : 0
const isInvalid = (n: number | null | undefined): boolean =>
  typeof n === 'number' && !Number.isFinite(n)

/** The location's heating share as a fraction. Missing or out of range (not 0-100) counts as all of it. */
export function heatingShare(location: Location): number {
  const pct = location.heatingSharePercent
  return typeof pct === 'number' && Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct / 100 : 1
}

export const NATIONAL_GRID = 'el-dk-location'
const areaGrid: Record<PriceArea, string> = { DK1: 'el-dk1-location', DK2: 'el-dk2-location' }

/** The grid-mix family for a municipality: its price area's, or the national average without one. */
export function gridFamilyFor(municipalityCode: string | null | undefined): string {
  const m = municipality(municipalityCode)
  return m ? areaGrid[m.priceArea] : NATIONAL_GRID
}

/** Which grid-mix series a line uses, and whether it is a year the publisher has not reached yet. */
export type GridChoice = {
  family: string
  /** True when the series has no figure for this date and its last published year is used instead */
  carried: boolean
}

/**
 * The grid-mix series to use for a line: the municipality's own (docs/adr/0031), else its price
 * area's (docs/adr/0012), else the national average.
 *
 * Energinet publishes the municipal declaration once a year, months into the following year. Until
 * it lands, that municipality has no figure for the new year. Rather than drop to the price area —
 * which changes a location's whole basis mid-year and reads as a silent correction — the series
 * keeps its last published year and says so (docs/adr/0049). The caller must show that: a carried
 * figure is a placeholder, and the real one replaces it when it is published.
 */
export function gridChoiceOn(location: Location, factors: readonly Factor[], date: string): GridChoice {
  const day = date.slice(0, 10)
  const has = (family: string) => factors.some((f) => f.family === family)
  const covered = (family: string) => factors.some((f) => f.family === family && (!f.validFrom || f.validFrom <= day) && (!f.validTo || f.validTo >= day))
  const m = location.municipalityCode !== undefined ? municipality(location.municipalityCode) : null
  const candidates = m ? [municipalityGridFamily(m.code), areaGrid[m.priceArea]] : location.municipalityCode === undefined ? [location.gridFamily] : []
  const own = candidates.filter((family) => family !== NATIONAL_GRID)
  // Specificity decides first, not coverage: the municipality's own series is preferred even for a
  // year it has not published yet, because it carries its last year forward. Otherwise a location
  // would flip from its municipality to the price area in January and back in May, when the
  // declaration lands. A series carries forward only into the year after its last — the publisher
  // is late by months, not by a decade, and a series that stopped years ago has been discontinued,
  // so it falls through to the next level as before.
  const canCarry = (family: string) =>
    has(family) && lastYear(factors, family) >= Number(day.slice(0, 4)) - CARRY_FORWARD_YEARS
  for (const family of own) {
    if (covered(family)) return { family, carried: false }
    if (canCarry(family)) return { family, carried: true }
  }
  return { family: NATIONAL_GRID, carried: false }
}

/** How far a series may carry its last published year forward. */
export const CARRY_FORWARD_YEARS = 1

/** The latest year a series has a figure for, or -Infinity when it has none. */
function lastYear(factors: readonly Factor[], family: string): number {
  let last = Number.NEGATIVE_INFINITY
  for (const f of factors) {
    if (f.family !== family || !f.validTo) continue
    last = Math.max(last, Number(f.validTo.slice(0, 4)))
  }
  return last
}

/** The series alone, for callers that do not report the carry-forward. */
export const gridFamilyOn = (location: Location, factors: readonly Factor[], date: string): string =>
  gridChoiceOn(location, factors, date).family

export function marketFactorId(location: Location): string {
  return marketInstruments.find((m) => m.id === location.marketInstrument)!.factorId
}

export function scope2Line(
  line: Scope2Line,
  location: Location,
  factors: readonly Factor[],
  period: Period,
  /** What the location's power purchase agreements cover in the period — market-based only. */
  coverage: Coverage = noCoverage,
): Scope2LineResult {
  const share = periodShare(line, period)
  const buildingShare = line.kind === 'heating' ? heatingShare(location) : 1
  const kWh = finiteOrZero(line.kWh) * share * buildingShare

  let locationFactor: Factor | null
  let marketFactor: Factor | null
  let locationValue: number | null
  let marketValue: number | null
  let locationParts: Scope2LineResult['locationParts']
  let marketParts: Scope2LineResult['marketParts']
  let carriedYears: CarriedYear[] = []
  /** The part a PPA covers, and what it contributes; 0 when there is no agreement. */
  let ppaKWh = 0
  let ppaT = 0
  if (line.kind === 'electricity') {
    // The original looks the grid mix up by family; there's no factor with the family's id.
    // A bill spanning two years is split so each part uses its own year's grid mix, which can
    // come from a different series: the municipality's for 2025 and the price area's for 2026.
    const gridFamily = gridFamilyOn(location, factors, line.date)
    const { series: grid, carried } = gridSeries(location, factors, line)
    carriedYears = carried
    const quantity = finiteOrZero(line.kWh)
    locationParts = factorSegments(grid, grid[0]?.id, line, period).map(({ factor: member, share: part }) => {
      const factor = member && (factors.find((f) => f.id === member.id) ?? null)
      const partKWh = quantity * part
      return { factor, kWh: partKWh, t: (partKWh * finiteOrZero(line.customFactor ?? factor?.value)) / 1000 }
    })
    const largest = [...locationParts].sort((a, b) => b.kWh - a.kWh)[0]
    locationFactor = largest?.factor ?? findFamilyMember(factors, gridFamily, line.date)
    const partsT = locationParts.reduce((t, p) => t + p.t, 0)
    locationValue =
      line.customFactor ??
      (locationParts.length > 1 && kWh > 0 ? (partsT * 1000) / kWh : (locationFactor?.value ?? null))
    // A PPA covers a quantity, so it takes a share of every line; the rest keeps the instrument
    // the location is on. Location-based above is untouched: that reports the physical grid.
    const uncovered = quantity * (1 - coverage.share)
    ppaKWh = quantity * coverage.share
    ppaT = (ppaKWh * finiteOrZero(coverage.factorValue)) / 1000
    // The residual mix is published per year too, so a bill spanning two years is split the same way.
    const marketSegments = factorSegments(factors, marketFactorId(location), line, period)
    marketParts = marketSegments.map(({ factor, share: part }) => {
      const partKWh = uncovered * part
      return { factor, kWh: partKWh, t: (partKWh * finiteOrZero(factor?.value)) / 1000 }
    })
    marketFactor = [...marketParts].sort((a, b) => b.kWh - a.kWh)[0]?.factor ?? findFactor(factors, marketFactorId(location), line.date)
    const marketPending =
      marketParts.some((p) => p.factor?.value == null && p.kWh > 0) ||
      (ppaKWh > 0 && coverage.factorValue === null)
    marketValue = marketPending
      ? null
      : kWh > 0
        ? ((marketParts.reduce((t, p) => t + p.t, 0) + ppaT) * 1000) / kWh
        : (marketFactor?.value ?? null)
  } else {
    locationFactor =
      findFactor(factors, location.heatingFactorId, line.date) ?? findFactor(factors, BEIS_HEATING, line.date)
    locationValue = line.customFactor ?? locationFactor?.value ?? null
    marketFactor = locationFactor
    marketValue = locationValue
    locationParts = [{ factor: locationFactor, kWh, t: (kWh * finiteOrZero(locationValue)) / 1000 }]
    marketParts = locationParts
  }

  const invalid = isInvalid(line.kWh) || isInvalid(line.customFactor)
  const warning = isInvalid(line.kWh)
    ? 'Mængden er ikke et gyldigt tal.'
    : isInvalid(line.customFactor)
      ? 'Faktoren er ikke et gyldigt tal.'
      : null

  return {
    line,
    share,
    buildingShare,
    kWh,
    locationFactor,
    locationValue,
    locationParts,
    carriedYears,
    marketFactor,
    marketValue,
    locationT: locationParts.reduce((t, p) => t + p.t, 0),
    marketParts,
    ppaKWh,
    ppaT,
    marketT: marketValue === null ? 0 : marketParts.reduce((t, p) => t + p.t, 0) + ppaT,
    pendingMarket: marketValue === null && kWh > 0,
    invalid,
    warning,
  }
}

/**
 * The grid mix for each calendar year a line touches, each from the series that year uses
 * (gridFamilyOn), as one family so factorSegments can split the line between them.
 */
function gridSeries(location: Location, factors: readonly Factor[], line: Scope2Line): { series: Factor[]; carried: CarriedYear[] } {
  const from = Number(line.date.slice(0, 4))
  const to = Math.max(from, Number((line.dateTo || line.date).slice(0, 4)))
  if (!Number.isInteger(from) || !Number.isInteger(to)) return { series: [], carried: [] }
  const series: Factor[] = []
  const carried: CarriedYear[] = []
  for (let y = from; y <= Math.min(to, from + 50); y++) {
    const choice = gridChoiceOn(location, factors, `${y}-07-01`)
    const member = findFamilyMember(factors, choice.family, `${y}-07-01`)
    if (member && !series.some((f) => f.id === member.id)) series.push({ ...member, family: 'grid' })
    if (choice.carried && member) carried.push({ year: y, factor: member })
  }
  return { series, carried }
}

function findFamilyMember(factors: readonly Factor[], family: string, date: string): Factor | null {
  const first = factors.find((f) => f.family === family)
  return first ? findFactor(factors, first.id, date) : null
}

/** Lines outside the period, or for a location that no longer exists, are left out. */
export function scope2Summary(
  locations: readonly Location[],
  lines: readonly Scope2Line[],
  factors: readonly Factor[],
  period: Period,
  ppas: readonly Ppa[] = [],
): Scope2Summary {
  const inPeriod = lines.filter((l) => periodShare(l, period) > 0)
  const perLocation = locations.map((location): LocationSummary => {
    const own = inPeriod.filter((l) => l.locationId === location.id)
    const ownElectricity = own.filter((l) => l.kind === 'electricity')
    // An agreement covers a quantity of the location's electricity in the period, so the cover is
    // worked out once for the location and then applies as a share of each of its lines.
    const electricityKWh = ownElectricity.reduce(
      (t, l) => t + finiteOrZero(l.kWh) * periodShare(l, period),
      0,
    )
    const coverage = ppaCoverage(ppas.filter((a) => a.locationId === location.id), period, electricityKWh)
    const electricity = ownElectricity.map((l) => scope2Line(l, location, factors, period, coverage))
    const heating = own.filter((l) => l.kind === 'heating').map((l) => scope2Line(l, location, factors, period))
    const sum = (rs: Scope2LineResult[], key: 'kWh' | 'locationT' | 'marketT') => rs.reduce((t, r) => t + r[key], 0)
    const electricityLocationT = sum(electricity, 'locationT')
    const electricityMarketT = sum(electricity, 'marketT')
    const heatingT = sum(heating, 'locationT')
    return {
      location,
      electricity,
      heating,
      electricityKWh: sum(electricity, 'kWh'),
      heatingKWh: sum(heating, 'kWh'),
      electricityLocationT,
      electricityMarketT,
      heatingT,
      locationTotal: electricityLocationT + heatingT,
      marketTotal: electricityMarketT + heatingT,
      coverage,
      // Faithful to the original: only electricity lines mark a location's market figure as pending.
      pendingMarket: electricity.some((r) => r.pendingMarket),
      pendingHeating: heating.some((r) => r.pendingMarket),
    }
  })

  const total = (key: keyof Pick<LocationSummary, 'electricityKWh' | 'heatingKWh' | 'electricityLocationT' | 'electricityMarketT' | 'heatingT'>) =>
    perLocation.reduce((t, l) => t + l[key], 0)
  const electricityKWh = total('electricityKWh')
  const electricityLocationT = total('electricityLocationT')
  const electricityMarketT = total('electricityMarketT')
  const heatingT = total('heatingT')
  const results = perLocation.flatMap((l) => [...l.electricity, ...l.heating])

  return {
    locations: perLocation,
    electricityKWh,
    heatingKWh: total('heatingKWh'),
    electricityLocationT,
    electricityMarketT,
    heatingT,
    locationTotal: electricityLocationT + heatingT,
    marketTotal: electricityMarketT + heatingT,
    pendingMarket: perLocation.some((l) => l.pendingMarket),
    pendingHeating: perLocation.some((l) => l.pendingHeating),
    invalidCount: results.filter((r) => r.invalid).length,
    averageGridFactor: electricityKWh > 0 ? (electricityLocationT * 1000) / electricityKWh : 0,
    // One entry per location and year, however many lines carried that year's figure.
    carried: perLocation.flatMap((l) => {
      const years = new Map<number, Factor>()
      for (const r of l.electricity) for (const c of r.carriedYears) years.set(c.year, c.factor)
      return [...years].sort(([a], [b]) => a - b).map(([year, factor]) => ({ location: l.location, year, factor }))
    }),
  }
}
