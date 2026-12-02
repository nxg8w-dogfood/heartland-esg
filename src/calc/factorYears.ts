// A year added to a factor family by hand: the publishing body has released its declaration, but
// the app's built-in table does not have that year yet.
//
// Without this the only way out was the carry-forward (ADR 0049), which keeps last year's figure
// and says so — right while nobody has the real number, wrong once the declaration is on the desk.
// The year belongs to the series, not to a location: Energinet publishes for a grid, so every
// location on that series gets the figure at once, and the carry-forward stops by itself.
//
// The value is the company's own entry, so it carries its source like any entered factor, and the
// year it covers is the whole calendar year — the same shape as the published members it joins.

import type { Factor } from '../data/factors'

export type AddedFactorYear = {
  id: string
  /** The family it joins, e.g. 'el-aarhus-location' */
  family: string
  /** The calendar year it covers */
  year: number
  /** In the family's own unit, e.g. kg CO2e/kWh */
  value: number
  /** Where the figure comes from, e.g. "Elmiks årsdeklaration 2026" */
  source: string
}

export const addedFactorId = (family: string, year: number) => `f-tilfoejet-${family}-${year}`

/** The years a family already has a figure for, in the table or added by hand. */
export function familyYears(factors: readonly Factor[], family: string): number[] {
  return factors
    .filter((f) => f.family === family && f.validFrom)
    .map((f) => Number(f.validFrom!.slice(0, 4)))
    .filter((y) => Number.isFinite(y))
    .sort((a, b) => a - b)
}

/** The newest member of a family: what an added year copies its name and unit from. */
function newest(factors: readonly Factor[], family: string): Factor | undefined {
  return factors.filter((f) => f.family === family).at(-1)
}

function asFactor(added: AddedFactorYear, like: Factor): Factor {
  return {
    ...like,
    id: addedFactorId(added.family, added.year),
    value: added.value,
    source: added.source || 'Indtastet',
    reference: `Indtastet for ${added.year}${added.source ? `, kilde: ${added.source}` : ''}`,
    validFrom: `${added.year}-01-01`,
    validTo: `${added.year}-12-31`,
    note: undefined,
  }
}

/**
 * The factor table with each added year in it, each sitting in its family in date order — the
 * family's order is what decides which member a line falls back on (findFactor), so a year added
 * for 2026 has to come after 2025 and a year added for 2024 before it.
 *
 * An added year for a year the family already covers is ignored: the table's own figure wins, so
 * a published declaration is never quietly replaced by something typed in earlier.
 */
export function withAddedYears(base: readonly Factor[], added: readonly AddedFactorYear[]): Factor[] {
  const out = [...base]
  for (const a of [...added].sort((x, y) => x.year - y.year)) {
    const like = newest(out, a.family)
    if (!like) continue
    if (familyYears(out, a.family).includes(a.year)) continue
    const from = `${a.year}-01-01`
    const members = out.map((f, i) => ({ f, i })).filter((x) => x.f.family === a.family)
    const before = members.filter((x) => (x.f.validFrom ?? '') <= from).at(-1)
    const at = before ? before.i + 1 : members[0].i
    out.splice(at, 0, asFactor(a, like))
  }
  return out
}

export type FamilyOption = {
  family: string
  /** What the series is called, e.g. "Elmiks Aarhus (Aarhus Kommune)" */
  label: string
  unit: string
  /** The years it already has a figure for */
  years: number[]
}

/**
 * The families a year can be added to, as the form shows them: one entry per family, named after
 * its newest member, with the years it already covers. A factor without a family is left out —
 * a single factor's value is changed under Indbygget tabel, not by adding a year.
 */
export function familyOptions(factors: readonly Factor[]): FamilyOption[] {
  const families = [...new Set(factors.filter((f) => f.family).map((f) => f.family!))]
  return families
    .map((family) => {
      const like = newest(factors, family)!
      return { family, label: `${like.name} (${like.region})`, unit: like.unit, years: familyYears(factors, family) }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'da'))
}
