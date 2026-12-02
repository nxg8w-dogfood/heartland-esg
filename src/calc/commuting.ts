// Scope 3 category 7, employee commuting: a staff survey scaled up to the whole workforce,
// ported from the original app.
//
// For each transport mode:
//   km per year = one-way km × 2 × office days per week × work weeks per year
//                 × (mode's respondents ÷ all respondents) × employees
//
// The one-way km and the office days are averages for one person who answered for that mode,
// never sums over the answers: they are multiplied by a head count, so a sum would multiply the
// mode's commuting by the number of respondents.
//
// Each survey stands for the calendar year it's dated in, and counts for the days of the
// reporting period that fall in that year, as a share of that year's days. A full year counts
// exactly once; a July–June period takes half of each year's survey. This deliberately
// differs from the original, which scaled every survey dated in the period by the whole
// period's days ÷ 365, so two surveys in a two-year period counted the commuting twice.

import type { Factor } from '../data/factors'
import { dayValue, periodYearsList, spanShare, spansOverlap, type Period } from './dates'
import { findFactor } from './findFactor'

export const commutingModes = [
  { id: 'k7-diesel', label: 'Dieselbil', factorId: 'f-c-diesel' },
  { id: 'k7-benzin', label: 'Benzinbil', factorId: 'f-c-benzin' },
  // BEIS' figure assumes the UK grid; the Danish-adjusted factor can be chosen instead.
  { id: 'k7-el', label: 'Elbil', factorId: 'f-c-el-beis', alternatives: ['f-c-el-dk'] },
  { id: 'k7-hybrid', label: 'Hybridbil', factorId: 'f-c-hybrid' },
  { id: 'k7-bus', label: 'Bus', factorId: 'f-c-bus' },
  { id: 'k7-tog', label: 'Tog', factorId: 'f-c-tog' },
  { id: 'k7-cykel', label: 'Cykel', factorId: 'f-c-cykel' },
  { id: 'k7-gaaende', label: 'Gående', factorId: 'f-c-gaaende' },
  { id: 'k7-andet', label: 'Andet (brugerangivet faktor)', factorId: 'f-c-andet' },
] as const satisfies readonly { id: string; label: string; factorId: string; alternatives?: readonly string[] }[]

export type CommutingModeId = (typeof commutingModes)[number]['id']

export type ModeAnswers = {
  respondents: number | null
  /** Average one-way distance for one person who answered for this mode */
  distanceKm: number | null
  /** Average office days a week for one person who answered for this mode */
  officeDaysPerWeek: number | null
  /** One of the mode's alternatives, replacing its default factor */
  factorId?: string | null
  /** kg CO2e/km */
  customFactor?: number | null
}

export type Survey = {
  id: string
  label: string
  /** When the survey was taken — not what it covers; see coversFrom/coversTo */
  date: string
  /**
   * The span the answers describe, which is not the same as when they were given: a survey taken
   * in August 2025 can cover the fiscal year to 31.07.2026. Both ends are needed; with either
   * missing, the survey stands for the calendar year of its date, as it did before this was
   * recorded.
   */
  coversFrom?: string | null
  coversTo?: string | null
  employees: number | null
  /** Number of replies; only used to show the response rate */
  responses: number | null
  workWeeksPerYear: number | null
  modes: Partial<Record<CommutingModeId, ModeAnswers>>
}

export type ModeResult = {
  mode: (typeof commutingModes)[number]
  answers: ModeAnswers | undefined
  /** Share of respondents using this mode */
  share: number
  kmPerYear: number
  kmInPeriod: number
  factor: Factor | null
  factorValue: number | null
  tCO2e: number
  pending: boolean
  /** The answers cannot be true, so the mode counts nothing until they are corrected */
  invalid: boolean
  /**
   * People answered for this mode, but it contributes no kilometres: the distance or the office
   * days are blank. The row reads 0 km and 0 tCO2e, and the survey total looks finished while
   * their share of the commuting is missing from it.
   */
  unanswered: boolean
  warning: string | null
}

export type SurveyResult = {
  survey: Survey
  modes: ModeResult[]
  totalRespondents: number
  /** Replies ÷ employees, as a percentage; null when either is missing */
  responseRate: number | null
  /** The calendar year the covered span starts in, or null when no span can be read */
  year: number | null
  /** The span the answers describe: recorded on the survey, or the calendar year of its date */
  covers: Period | null
  /** Share of the survey's year that falls in the period, 0 to 1 */
  yearShare: number
  /** tCO2e for a whole year, before scaling to the period */
  annualT: number
  total: number
  /**
   * Replies that belong to a mode contributing no kilometres, and their share of all replies.
   * The share is what matters: one reply without a distance is a rounding error, 26 of 32 means
   * four fifths of the commuting is absent from a total that looks finished.
   */
  unansweredRespondents: number
  unansweredShare: number
}

export type Category7 = {
  /** Surveys whose year overlaps the period */
  surveys: SurveyResult[]
  total: number
  /** Years with more than one survey. Each would count for the year, so commuting is counted twice. */
  duplicateYears: number[]
  /** Years (or parts of years) in the period that no survey covers, so nothing is counted for them */
  yearsWithoutSurvey: number[]
}

const finiteOrZero = (n: number | null | undefined): number =>
  typeof n === 'number' && Number.isFinite(n) ? n : 0

/** Nobody is at the office more days than the week has. */
export const DAYS_IN_WEEK = 7

const formatDays = (n: number) => n.toLocaleString('da-DK', { maximumFractionDigits: 2 })

/** A mode gives no kilometres when either answer behind them is blank. */
const isMissingAnswer = (answers: ModeAnswers | undefined) =>
  !finiteOrZero(answers?.distanceKm) || !finiteOrZero(answers?.officeDaysPerWeek)

/** Which of the two answers is missing, so the reader knows which box to fill in. */
function missingAnswerWarning(answers: ModeAnswers | undefined): string {
  const noDistance = !finiteOrZero(answers?.distanceKm)
  const noDays = !finiteOrZero(answers?.officeDaysPerWeek)
  const what = noDistance && noDays ? 'Afstand én vej og kontordage pr. uge mangler'
    : noDistance ? 'Afstand én vej mangler'
    : 'Kontordage pr. uge mangler'
  return `${what}, så besvarelserne for dette transportmiddel giver 0 km og tæller ikke med i totalen.`
}

/**
 * The span a survey's answers describe: the one it records, or the calendar year of its date when
 * it records none. Null when neither can be read, so the survey counts nothing.
 */
export function surveyCovers(survey: Survey): Period | null {
  const from = survey.coversFrom
  const to = survey.coversTo
  if (from && to && !Number.isNaN(dayValue(from)) && !Number.isNaN(dayValue(to)) && dayValue(from) <= dayValue(to)) {
    return { start: from, end: to }
  }
  const day = dayValue(survey.date)
  if (Number.isNaN(day)) return null
  const year = new Date(day).getUTCFullYear()
  return { start: `${year}-01-01`, end: `${year}-12-31` }
}

export function surveyResult(survey: Survey, factors: readonly Factor[], period: Period): SurveyResult {
  const totalRespondents = commutingModes.reduce((t, m) => t + finiteOrZero(survey.modes[m.id]?.respondents), 0)
  const employees = finiteOrZero(survey.employees)
  const weeks = finiteOrZero(survey.workWeeksPerYear)
  const covers = surveyCovers(survey)
  const year = covers === null ? null : new Date(dayValue(covers.start)).getUTCFullYear()
  const share = covers === null ? 0 : spanShare(covers, period)

  const modes = commutingModes.map((mode): ModeResult => {
    const answers = survey.modes[mode.id]
    const modeShare = totalRespondents > 0 ? finiteOrZero(answers?.respondents) / totalRespondents : 0
    // A week has seven days, so office days outside 0–7 cannot be true. The arithmetic accepts 18
    // and turns a 82 km commute into 3,6 million km a year, which is how it reached a report.
    // The mode counts nothing until the answer is corrected, rather than counting a wrong number.
    const days = finiteOrZero(answers?.officeDaysPerWeek)
    const invalid = days < 0 || days > DAYS_IN_WEEK
    const invalidWarning = invalid
      ? `Kontordage pr. uge er ${formatDays(days)}. En uge har ${DAYS_IN_WEEK} dage, så tallet kan ikke passe — linjen tæller ikke med, før det er rettet.`
      : null
    const kmPerYear = invalid ? 0 : finiteOrZero(answers?.distanceKm) * 2 * days * weeks * modeShare * employees
    const kmInPeriod = kmPerYear * share
    // Replies but no kilometres: a blank distance or no office days. `pending` does not catch it —
    // that one needs km above zero — so the row reads 0 and the survey total looks finished. The
    // test is the two blank answers, not kmPerYear === 0, which is also zero when the number of
    // employees is missing — that has its own warning and is not this mode's answer to give.
    const unanswered =
      !invalid && finiteOrZero(answers?.respondents) > 0 && isMissingAnswer(answers)
    const factor = findFactor(factors, answers?.factorId ?? mode.factorId, survey.date)
    const factorValue = answers?.customFactor ?? factor?.value ?? null
    return {
      mode,
      answers,
      share: modeShare,
      kmPerYear,
      kmInPeriod,
      factor,
      factorValue,
      tCO2e: (kmInPeriod * finiteOrZero(factorValue)) / 1000,
      pending: factorValue === null && kmInPeriod > 0,
      invalid,
      unanswered,
      warning: invalidWarning ?? (unanswered ? missingAnswerWarning(answers) : null),
    }
  })

  const replies = finiteOrZero(survey.responses)
  const unansweredRespondents = modes
    .filter((m) => m.unanswered)
    .reduce((t, m) => t + finiteOrZero(m.answers?.respondents), 0)
  return {
    survey,
    modes,
    unansweredRespondents,
    unansweredShare: totalRespondents > 0 ? unansweredRespondents / totalRespondents : 0,
    totalRespondents,
    responseRate: survey.responses != null && employees > 0 ? (replies / employees) * 100 : null,
    year,
    covers,
    yearShare: share,
    annualT: modes.reduce((t, m) => t + (m.kmPerYear * finiteOrZero(m.factorValue)) / 1000, 0),
    total: modes.reduce((t, m) => t + m.tCO2e, 0),
  }
}

export function category7(surveys: readonly Survey[], factors: readonly Factor[], period: Period): Category7 {
  const results = surveys.map((s) => surveyResult(s, factors, period)).filter((r) => r.yearShare > 0)
  // Two surveys count twice wherever their spans overlap, whatever years they are dated in: a
  // survey covering the fiscal year to July 2026 and one covering calendar 2026 share seven months.
  const overlapping = new Set<number>()
  for (let i = 0; i < results.length; i++) {
    for (let j = i + 1; j < results.length; j++) {
      const a = results[i].covers
      const b = results[j].covers
      if (a && b && spansOverlap(a, b)) {
        overlapping.add(results[i].year!)
        overlapping.add(results[j].year!)
      }
    }
  }
  // A year nothing covers at all; a partly covered year is reported by the share on each survey.
  const covered = (year: number) =>
    results.some((r) => r.covers && spansOverlap(r.covers, { start: `${year}-01-01`, end: `${year}-12-31` }))
  return {
    surveys: results,
    total: results.reduce((t, r) => t + r.total, 0),
    duplicateYears: [...overlapping].sort((a, b) => a - b),
    yearsWithoutSurvey: periodYearsList(period).filter((y) => !covered(y)),
  }
}
