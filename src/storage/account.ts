// The whole climate account as one versioned, serialisable object: what the storage layer
// saves and loads. Loading validates the structure and drops
// records the app couldn't use (an unknown line type, a record without an id), and reports how
// many, rather than failing or crashing later.

import type { ActivityLine } from '../calc/activity'
import type { Survey } from '../calc/commuting'
import { defaultPeriod, periodError, periodFromRange, sortPeriods, type FiscalPeriod } from '../calc/periods'
import type { Investment } from '../calc/investments'
import { scope1Groups, type Scope1Line } from '../calc/scope1'
import type { Vehicle } from '../calc/vehicles'
import { NATIONAL_GRID, type Location, type Scope2Line } from '../calc/scope2'
import type { Ppa } from '../calc/ppa'
import { municipality } from '../data/municipalities'
import { category1Groups, category4Groups, category4SpendGroups, category5Groups, category6Groups, defaultCategory3Params, type Category3Params } from '../calc/scope3'
import { noDeflation, type Deflation, type SpendLine } from '../calc/spend'
import { factors } from '../data/factors'
import { factorPublications } from '../data/factorPublications'
import type { FactorSourceChoice, FactorSources } from '../calc/factorSources'
import type { AddedFactorYear } from '../calc/factorYears'
import { emptyLedger, type LedgerState } from '../ledger/state'
import { toHandling } from '../calc/spendRules'
import { migrateRuleEdits, type OwnPostingRule, type PostingRuleEdit } from '../calc/ledger'
import { defaultLocation } from '../scope2/defaultLocation'
import { defaultRelevance, type Relevance } from '../scope3/relevance'
import { newId } from '../newId'

/**
 * 2: values entered for blank factors became per-factor source choices (factorSources).
 * 3: the one reporting period became the company's fiscal periods (docs/adr/0013).
 */
export const ACCOUNT_VERSION = 3

export type AccountData = {
  version: typeof ACCOUNT_VERSION
  /** The company's fiscal periods, at least one, not overlapping (docs/adr/0013) */
  periods: FiscalPeriod[]
  /** The company's diesel and petrol cars, which Scope 1 lines can refer to (ADR 0009) */
  vehicles: Vehicle[]
  scope1Lines: Scope1Line[]
  locations: Location[]
  scope2Lines: Scope2Line[]
  /** Power purchase agreements per location; market-based only (ADR 0048) */
  ppas: Ppa[]
  /** Where each factor's value comes from, by factor id; missing means the built-in table */
  factorSources: FactorSources
  /** Years added to a factor family by hand, when the table has not got that year yet (ADR 0052) */
  addedFactorYears: AddedFactorYear[]
  relevance: Relevance
  category3Params: Category3Params
  cat1Lines: SpendLine[]
  /** Category 4: freight in tonne-km */
  cat4Lines: ActivityLine[]
  /** Category 4: courier and parcels, by spend */
  cat4SpendLines: SpendLine[]
  cat5Lines: ActivityLine[]
  cat6Lines: ActivityLine[]
  surveys: Survey[]
  investments: Investment[]
  deflation: Deflation
  ledger: LedgerState
}

export function emptyAccount(): AccountData {
  return {
    version: ACCOUNT_VERSION,
    periods: [defaultPeriod(newId())],
    vehicles: [],
    scope1Lines: [],
    locations: [defaultLocation()],
    ppas: [],
    scope2Lines: [],
    factorSources: {},
    addedFactorYears: [],
    relevance: defaultRelevance(),
    category3Params: defaultCategory3Params(factors),
    cat1Lines: [],
    cat4Lines: [],
    cat4SpendLines: [],
    cat5Lines: [],
    cat6Lines: [],
    surveys: [],
    investments: [],
    deflation: noDeflation,
    ledger: emptyLedger,
  }
}

export type LoadResult =
  | { ok: true; account: AccountData; dropped: number; notes: string[] }
  | { ok: false; error: string }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const hasId = (v: unknown): v is { id: string } => isObject(v) && typeof v.id === 'string' && v.id !== ''
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/**
 * Parses saved or imported data. Missing sections get their defaults. Records without an id,
 * lines of an unknown type, and Scope 2 lines for a location that doesn't exist are dropped.
 */
/**
 * Changes to approved rules written under ADR 0018, read from older data. Each becomes an own
 * rule standing in the approved rule's place (ADR 0046), so nothing reclassifies.
 */
function migratedEdits(edits: readonly PostingRuleEdit[]): OwnPostingRule[] {
  // One change per rule, as before: a later one for the same rule replaced an earlier one.
  return migrateRuleEdits([...new Map(edits.map((e) => [e.ruleId, e])).values()])
}

export function parseAccount(input: unknown): LoadResult {
  if (!isObject(input)) return { ok: false, error: 'Filen indeholder ikke et klimaregnskab.' }
  if (input.version !== 1 && input.version !== 2 && input.version !== ACCOUNT_VERSION) {
    return { ok: false, error: `Ukendt version (${String(input.version)}). Filen er fra en anden version af appen.` }
  }
  const notes: string[] = []
  const base = emptyAccount()
  let dropped = 0
  const list = <T,>(value: unknown, keep: (item: Record<string, unknown>) => boolean = () => true): T[] => {
    if (!Array.isArray(value)) return []
    const kept = value.filter((item) => hasId(item) && keep(item as Record<string, unknown>))
    dropped += value.length - kept.length
    return kept as T[]
  }

  const groupIn = (ids: readonly { id: string }[]) => {
    const known = new Set(ids.map((g) => g.id))
    return (item: Record<string, unknown>) => typeof item.group === 'string' && known.has(item.group)
  }

  const periods = parsePeriods(input, notes, () => dropped++) ?? base.periods
  // An unknown municipality code is dropped, so the location falls back to the national grid mix.
  // A heating share outside 0-100 % is dropped too, so the location counts all of its heat.
  const locations = Array.isArray(input.locations)
    ? list<Location>(input.locations)
        .map((l) => (l.municipalityCode && !municipality(l.municipalityCode) ? { ...l, municipalityCode: null, gridFamily: NATIONAL_GRID } : l))
        .map((l) => (l.heatingSharePercent != null && !(typeof l.heatingSharePercent === 'number' && l.heatingSharePercent >= 0 && l.heatingSharePercent <= 100) ? { ...l, heatingSharePercent: null } : l))
    : base.locations
  const locationIds = new Set(locations.map((l) => l.id))
  const ledgerIn = isObject(input.ledger) ? input.ledger : {}
  const legacyEdits = list<PostingRuleEdit>(ledgerIn.ruleEdits, (e) =>
    typeof e.ruleId === 'string' && e.ruleId !== '' && toHandling(e.handling) !== null &&
    (e.factorId === null || typeof e.factorId === 'string') &&
    (e.moveTo === null || (typeof e.moveTo === 'number' && Number.isInteger(e.moveTo) && e.moveTo >= 1 && e.moveTo <= 15)))
    .map((e) => ({ ...e, handling: toHandling(e.handling)!, reason: typeof e.reason === 'string' ? e.reason : '', editedOn: typeof e.editedOn === 'string' ? e.editedOn : '' }))
  const migrated = migratedEdits(legacyEdits)
  const postings = list<LedgerState['postings'][number]>(ledgerIn.postings)
  const postingIds = new Set(postings.map((p) => p.id))
  const manual = isObject(ledgerIn.manual)
    ? Object.fromEntries(Object.entries(ledgerIn.manual).filter(([id, m]) => {
        const keep = postingIds.has(id) && isObject(m)
        if (!keep) dropped++
        return keep
      }))
    : {}

  const factorSources: FactorSources = {}
  if (input.version === 1 && isObject(input.enteredFactors)) {
    // Version 1 stored values entered for blank factors. They become manual choices.
    for (const [id, v] of Object.entries(input.enteredFactors)) {
      if (typeof v !== 'number' || !Number.isFinite(v) || !factors.some((f) => f.id === id && f.value === null)) { dropped++; continue }
      factorSources[id] = { kind: 'manual', value: v, source: 'Indtastet (fra en tidligere version)', date: '' }
    }
    if ('f-s2-el-residual' in factorSources) {
      notes.push('Den tidligere indtastede residualmiks gælder nu kun linjer til og med 2021; 2022-2025 bruger Energinets generelle eldeklaration, og 2026 har sin egen faktor under Faktorer.')
    }
  } else if (isObject(input.factorSources)) {
    for (const [id, c] of Object.entries(input.factorSources)) {
      if (validChoice(id, c)) factorSources[id] = c
      else dropped++
    }
  }

  const vehicles = list<Vehicle>(input.vehicles, (v) =>
    typeof v.plate === 'string' && (v.fuel === 'diesel' || v.fuel === 'benzin') &&
    (v.kmPerLitre === null || (typeof v.kmPerLitre === 'number' && Number.isFinite(v.kmPerLitre) && v.kmPerLitre > 0)) &&
    (v.pluginHybrid === undefined || typeof v.pluginHybrid === 'boolean') &&
    (v.whPerKm == null || (typeof v.whPerKm === 'number' && Number.isFinite(v.whPerKm) && v.whPerKm > 0)) &&
    (v.fuelSharePercent == null || (typeof v.fuelSharePercent === 'number' && v.fuelSharePercent >= 0 && v.fuelSharePercent <= 100)))
  const vehicleIds = new Set(vehicles.map((v) => v.id))
  const scope1Known = groupIn(scope1Groups)

  const account: AccountData = {
    version: ACCOUNT_VERSION,
    periods,
    vehicles,
    // A line in km without its car can't be calculated, so it's dropped; a line in litres
    // just loses the reference.
    scope1Lines: list<Scope1Line>(input.scope1Lines, (l) => scope1Known(l) && (l.distanceKm == null || (typeof l.vehicleId === 'string' && vehicleIds.has(l.vehicleId))))
      .map((l) => (l.vehicleId && !vehicleIds.has(l.vehicleId) ? { ...l, vehicleId: null } : l)),
    locations,
    scope2Lines: list(input.scope2Lines, (l) => typeof l.locationId === 'string' && locationIds.has(l.locationId)),
    // An agreement whose location is gone is dropped, like a line's: it covers nothing.
    ppas: list<Ppa>(input.ppas, (a) =>
      typeof a.locationId === 'string' && locationIds.has(a.locationId) &&
      isIsoDate(a.from) && isIsoDate(a.to) && String(a.to) >= String(a.from))
      .map((a) => ({
        ...a,
        name: typeof a.name === 'string' ? a.name : '',
        coveredKWh: typeof a.coveredKWh === 'number' && Number.isFinite(a.coveredKWh) ? a.coveredKWh : null,
        factorValue: typeof a.factorValue === 'number' && Number.isFinite(a.factorValue) ? a.factorValue : null,
        reference: typeof a.reference === 'string' ? a.reference : '',
      })),
    factorSources,
    // A year for a family the app does not know, or for a year the table already publishes, is
    // nothing the app can use: withAddedYears ignores it, so it is dropped on the way in.
    addedFactorYears: list<AddedFactorYear>(input.addedFactorYears, (y) =>
      typeof y.family === 'string' && factors.some((f) => f.family === y.family) &&
      typeof y.year === 'number' && Number.isInteger(y.year) && y.year >= 1990 && y.year <= 2100 &&
      typeof y.value === 'number' && Number.isFinite(y.value) && y.value >= 0)
      .map((y) => ({ ...y, source: typeof y.source === 'string' ? y.source : '' })),
    relevance: isObject(input.relevance) ? { ...base.relevance, ...(input.relevance as Relevance) } : base.relevance,
    category3Params: isObject(input.category3Params) && typeof input.category3Params.gridLoss === 'number' && typeof input.category3Params.wttRatio === 'number'
      ? { gridLoss: input.category3Params.gridLoss, wttRatio: input.category3Params.wttRatio }
      : base.category3Params,
    cat1Lines: list(input.cat1Lines, groupIn(category1Groups)),
    cat4Lines: list(input.cat4Lines, groupIn(category4Groups)),
    cat4SpendLines: list(input.cat4SpendLines, groupIn(category4SpendGroups)),
    // A waste line keeps its address only while the location exists.
    cat5Lines: list<ActivityLine>(input.cat5Lines, groupIn(category5Groups)).map(({ locationId, ...l }) =>
      typeof locationId === 'string' && locationIds.has(locationId) ? { ...l, locationId } : l),
    cat6Lines: list(input.cat6Lines, groupIn(category6Groups)),
    surveys: list(input.surveys, (s) => isObject(s.modes)),
    // A factor id that isn't text is dropped, so the holding falls back to its own factor. Holdings
    // saved before the investment amount existed have none, only imported ones have an
    // OrganizationID and business area, and only one bought or sold during the year has owned dates.
    investments: list<Investment>(input.investments).map(({ factorId, organizationId, businessArea, ownedFrom, ownedTo, excluded, excludedReason, complete, ...i }) => ({
      ...i,
      investmentDKK: typeof i.investmentDKK === 'number' && Number.isFinite(i.investmentDKK) ? i.investmentDKK : null,
      ...(typeof factorId === 'string' && factorId ? { factorId } : {}),
      ...(typeof organizationId === 'string' && organizationId ? { organizationId } : {}),
      ...(typeof businessArea === 'string' && businessArea ? { businessArea } : {}),
      ...(isIsoDate(ownedFrom) ? { ownedFrom } : {}),
      ...(isIsoDate(ownedTo) ? { ownedTo } : {}),
      ...(excluded === true ? { excluded, excludedReason: typeof excludedReason === 'string' ? excludedReason : '' } : {}),
      ...(complete === true ? { complete } : {}),
    })),
    deflation: isObject(input.deflation) && Array.isArray(input.deflation.series)
      ? { ...noDeflation, ...(input.deflation as Partial<Deflation>) }
      : base.deflation,
    ledger: {
      postings,
      imports: list(ledgerIn.imports),
      rules: list(ledgerIn.rules, (r) => Array.isArray(r.conditions)),
      // Changes written before ADR 0046 become a switched-off rule plus an own rule in its place.
      disabledRules: [
        ...list<LedgerState['disabledRules'][number]>(ledgerIn.disabledRules, (d) => typeof d.ruleId === 'string' && d.ruleId !== '')
          .map((d) => ({ id: d.id, ruleId: d.ruleId, reason: typeof d.reason === 'string' ? d.reason : '', editedOn: typeof d.editedOn === 'string' ? d.editedOn : '' })),
      ],
      // A rule written in the app, kept only when it can actually match something.
      ownRules: [...migrated, ...list<LedgerState['ownRules'][number]>(ledgerIn.ownRules, (r) =>
        typeof r.id === 'string' && r.id !== '' &&
        typeof r.searchWord === 'string' && r.searchWord.trim() !== '' &&
        toHandling(r.handling) !== null &&
        (r.appliesTo === null || (typeof r.appliesTo === 'number' && Number.isInteger(r.appliesTo) && r.appliesTo >= 1 && r.appliesTo <= 15)) &&
        (r.moveTo === null || (typeof r.moveTo === 'number' && Number.isInteger(r.moveTo) && r.moveTo >= 1 && r.moveTo <= 15)) &&
        (r.factorCode === null || typeof r.factorCode === 'string'))
        .map((r) => ({
          ...r, own: true as const, handling: toHandling(r.handling)!,
          priority: typeof r.priority === 'number' && Number.isFinite(r.priority) ? r.priority : 0,
          reason: typeof r.reason === 'string' ? r.reason : '',
          approvedOn: '', editedOn: typeof r.editedOn === 'string' ? r.editedOn : '',
        }))],
      manual: manual as LedgerState['manual'],
    },
  }
  return { ok: true, account, dropped, notes }
}

/**
 * The account's periods. Periods that aren't valid, or that overlap one kept before them, are
 * dropped. An account from before periods existed (versions 1 and 2) had one date range, which
 * becomes its first period. Returns undefined when there's nothing to use, for the default.
 */
function parsePeriods(input: Record<string, unknown>, notes: string[], drop: () => void): FiscalPeriod[] | undefined {
  if (Array.isArray(input.periods)) {
    const kept: FiscalPeriod[] = []
    for (const p of input.periods) {
      const r = isObject(p) ? p : {}
      const candidate = typeof r.id === 'string' && r.id && typeof r.name === 'string' && typeof r.start === 'string' && typeof r.end === 'string'
        ? { id: r.id, name: r.name, start: r.start, end: r.end }
        : null
      if (candidate && !kept.some((k) => k.id === candidate.id) && periodError(candidate, kept) === null) kept.push(candidate)
      else drop()
    }
    if (kept.length) return sortPeriods(kept)
  }
  const old = input.period
  if (isObject(old) && isIsoDate(old.start) && isIsoDate(old.end) && old.start < old.end) {
    const period = periodFromRange(newId(), { start: old.start, end: old.end })
    notes.push(`Perioden ${period.start} til ${period.end} er nu regnskabsperioden ${period.name}. Ret den, eller tilføj flere, under Koncern.`)
    return [period]
  }
  return undefined
}

/** A stored choice is used only if it still makes sense for a factor that still exists. */
function validChoice(id: string, c: unknown): c is FactorSourceChoice {
  if (!isObject(c) || !factors.some((f) => f.id === id)) return false
  const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  switch (c.kind) {
    case 'builtin': return true
    case 'publication': return factorPublications.some((p) => p.id === c.publicationId && id in p.values)
    case 'manual': return finite(c.value) && typeof c.source === 'string'
    case 'api': return finite(c.value) && typeof c.providerId === 'string' && typeof c.fetchedAt === 'string'
    default: return false
  }
}
