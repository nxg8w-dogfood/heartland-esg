import { describe, expect, it } from 'vitest'
import { factors } from '../data/factors'
import { category7, commutingModes, surveyResult, type ModeAnswers, type Survey } from './commuting'
import { periodYearsList, yearShare } from './dates'

const year2025 = { start: '2025-01-01', end: '2025-12-31' }

const survey = (o: Partial<Survey> = {}): Survey => ({
  id: 's',
  label: 'Pendling 2025',
  date: '2025-03-01',
  employees: 100,
  responses: 40,
  workWeeksPerYear: 46,
  modes: {
    // 40 respondents: 20 by diesel car, 10 by train, 10 by bike.
    'k7-diesel': { respondents: 20, distanceKm: 15, officeDaysPerWeek: 4 },
    'k7-tog': { respondents: 10, distanceKm: 30, officeDaysPerWeek: 3 },
    'k7-cykel': { respondents: 10, distanceKm: 5, officeDaysPerWeek: 5 },
  },
  ...o,
})

describe('yearShare', () => {
  it('is 1 for a whole calendar year, leap years included', () => {
    expect(yearShare(2025, year2025)).toBe(1)
    expect(yearShare(2024, { start: '2024-01-01', end: '2024-12-31' })).toBe(1)
  })

  it('counts the period days in that year over the year length', () => {
    expect(yearShare(2025, { start: '2025-01-01', end: '2025-03-31' })).toBe(90 / 365)
    expect(yearShare(2024, { start: '2024-01-01', end: '2024-03-31' })).toBe(91 / 366)
  })

  it('splits a financial year between the two calendar years', () => {
    const fy = { start: '2025-07-01', end: '2026-06-30' }
    expect(yearShare(2025, fy)).toBe(184 / 365)
    expect(yearShare(2026, fy)).toBe(181 / 365)
    expect(yearShare(2027, fy)).toBe(0)
  })

  it('is 0 for a reversed or invalid period', () => {
    expect(yearShare(2025, { start: '2025-12-31', end: '2025-01-01' })).toBe(0)
    expect(yearShare(2025, { start: '', end: '2025-01-01' })).toBe(0)
  })
})

describe('periodYearsList', () => {
  it('lists the calendar years a period touches', () => {
    expect(periodYearsList({ start: '2024-07-01', end: '2026-02-28' })).toEqual([2024, 2025, 2026])
    expect(periodYearsList(year2025)).toEqual([2025])
    expect(periodYearsList({ start: '2025-12-31', end: '2025-01-01' })).toEqual([])
  })
})

describe('surveyResult', () => {
  // Expected values were checked against the original app's own calculation.
  const r = surveyResult(survey(), factors, year2025)
  const mode = (id: string) => r.modes.find((m) => m.mode.id === id)!

  it('scales each mode up to all employees by its share of respondents', () => {
    expect(r.totalRespondents).toBe(40)
    expect(mode('k7-diesel').share).toBe(0.5)
    // 15 km × 2 × 4 days × 46 weeks × 0.5 × 100 employees
    expect(mode('k7-diesel').kmPerYear).toBe(276_000)
    expect(mode('k7-tog').kmPerYear).toBe(30 * 2 * 3 * 46 * 0.25 * 100)
  })

  it('multiplies km by the mode factor', () => {
    expect(mode('k7-diesel').tCO2e).toBeCloseTo((276_000 * 0.17304) / 1000, 9)
    expect(mode('k7-tog').tCO2e).toBeCloseTo((207_000 * 0.03546) / 1000, 9)
    expect(mode('k7-cykel').tCO2e).toBe(0)
    expect(r.total).toBeCloseTo(47.75904 + 7.34022, 9)
  })

  it('reports the response rate', () => {
    expect(r.responseRate).toBe(40)
    expect(surveyResult(survey({ responses: null }), factors, year2025).responseRate).toBeNull()
  })

  it('scales to a shorter period', () => {
    const q1 = surveyResult(survey(), factors, { start: '2025-01-01', end: '2025-03-31' })
    expect(q1.total).toBeCloseTo((r.total * 90) / 365, 9)
    expect(q1.annualT).toBeCloseTo(r.total, 9)
  })

  it('stands for the calendar year it is dated in', () => {
    expect(r.year).toBe(2025)
    expect(r.yearShare).toBe(1)
    expect(surveyResult(survey({ date: 'nope' }), factors, year2025)).toMatchObject({ year: null, yearShare: 0, total: 0 })
  })

  it('uses the Danish-adjusted factor for electric cars when chosen', () => {
    const answers = { respondents: 10, distanceKm: 20, officeDaysPerWeek: 5 }
    const beis = surveyResult(survey({ modes: { 'k7-el': answers } }), factors, year2025)
    const dk = surveyResult(survey({ modes: { 'k7-el': { ...answers, factorId: 'f-c-el-dk' } } }), factors, year2025)
    expect(beis.modes.find((m) => m.mode.id === 'k7-el')!.factorValue).toBe(0.04047)
    expect(dk.total / beis.total).toBeCloseTo(0.01347 / 0.04047, 12)
  })

  it('is pending for "other" until a factor is entered', () => {
    const answers = { respondents: 5, distanceKm: 10, officeDaysPerWeek: 5 }
    const pending = surveyResult(survey({ modes: { 'k7-andet': answers } }), factors, year2025)
    expect(pending.modes.find((m) => m.mode.id === 'k7-andet')!.pending).toBe(true)
    const entered = surveyResult(survey({ modes: { 'k7-andet': { ...answers, customFactor: 0.1 } } }), factors, year2025)
    expect(entered.total).toBeCloseTo((10 * 2 * 5 * 46 * 100 * 0.1) / 1000, 9)
  })

  it('gives zero without employees, respondents or work weeks', () => {
    expect(surveyResult(survey({ employees: null }), factors, year2025).total).toBe(0)
    expect(surveyResult(survey({ workWeeksPerYear: 0 }), factors, year2025).total).toBe(0)
    expect(surveyResult(survey({ modes: {} }), factors, year2025).totalRespondents).toBe(0)
  })

  it('lists every mode, in the original order', () => {
    expect(r.modes.map((m) => m.mode.id)).toEqual(commutingModes.map((m) => m.id))
  })
})

describe('category7', () => {
  const twoYears = { start: '2024-01-01', end: '2025-12-31' }

  it('counts a survey for the part of its year inside the period', () => {
    const c = category7([survey({ id: 'a' }), survey({ id: 'b', date: '2024-06-01' })], factors, year2025)
    expect(c.surveys.map((s) => s.survey.id)).toEqual(['a'])
    expect(c.total).toBeCloseTo(surveyResult(survey(), factors, year2025).total, 9)
  })

  it('counts each survey once for its own year in a two-year period', () => {
    const annual = surveyResult(survey(), factors, year2025).annualT
    const c = category7([survey({ id: 'a' }), survey({ id: 'b', date: '2024-06-01' })], factors, twoYears)
    expect(c.total).toBeCloseTo(2 * annual, 9)
    expect(c.duplicateYears).toEqual([])
    expect(c.yearsWithoutSurvey).toEqual([])
  })

  it('takes half of each year for a July–June financial year', () => {
    const fy = { start: '2025-07-01', end: '2026-06-30' }
    const c = category7([survey({ id: 'a', date: '2025-03-01' }), survey({ id: 'b', date: '2026-02-01', employees: 200 })], factors, fy)
    const annual = surveyResult(survey(), factors, year2025).annualT
    expect(c.total).toBeCloseTo(annual * (184 / 365) + 2 * annual * (181 / 365), 9)
  })

  it('counts a survey dated outside the period if its year overlaps it', () => {
    // Dated March 2025; the period starts in July 2025.
    const c = category7([survey({ date: '2025-03-01' })], factors, { start: '2025-07-01', end: '2025-12-31' })
    expect(c.surveys).toHaveLength(1)
    expect(c.surveys[0].yearShare).toBe(184 / 365)
  })

  it('flags two surveys for the same year', () => {
    const c = category7([survey({ id: 'a' }), survey({ id: 'b', date: '2025-10-01' })], factors, year2025)
    expect(c.duplicateYears).toEqual([2025])
  })

  it('flags years in the period without a survey', () => {
    expect(category7([survey({})], factors, twoYears).yearsWithoutSurvey).toEqual([2024])
    expect(category7([], factors, year2025).yearsWithoutSurvey).toEqual([2025])
  })

  it('gives zero with no surveys', () => {
    expect(category7([], factors, year2025)).toMatchObject({ surveys: [], total: 0, duplicateYears: [] })
  })
})

describe('the DK-adjusted electric car by survey year', () => {
  it('uses the 2026 factor for a 2026 survey', () => {
    const year2026 = { start: '2026-01-01', end: '2026-12-31' }
    const r = surveyResult(survey({ date: '2026-03-01', modes: { 'k7-el': { respondents: 10, distanceKm: 20, officeDaysPerWeek: 4, factorId: 'f-c-el-dk' } } }), factors, year2026)
    const r25 = surveyResult(survey({ modes: { 'k7-el': { respondents: 10, distanceKm: 20, officeDaysPerWeek: 4, factorId: 'f-c-el-dk' } } }), factors, year2025)
    expect(r.total / r25.total).toBeCloseTo(0.01145 / 0.01347, 12)
  })
})

describe('office days a week cannot exceed the week', () => {
  // Line's own survey: 5 respondents, 81,6 km one way, 18 office days a week — which the
  // arithmetic turned into 3.603.456 km a year and carried into the account.
  const survey = (days: number | null): Survey => ({
    id: 's1', label: 'Pendling 2025', date: '2025-06-01', employees: 6, responses: 6, workWeeksPerYear: 46,
    modes: { 'k7-benzin': { respondents: 5, distanceKm: 81.6, officeDaysPerWeek: days } },
  })
  const mode = (days: number | null) =>
    surveyResult(survey(days), factors, { start: '2025-01-01', end: '2025-12-31' }).modes.find((m) => m.mode.id === 'k7-benzin')!

  it('counts nothing and says why when the answer cannot be true', () => {
    const m = mode(18)
    expect(m.invalid).toBe(true)
    expect(m.kmPerYear).toBe(0)
    expect(m.tCO2e).toBe(0)
    expect(m.warning).toContain('Kontordage pr. uge er 18')
    expect(m.warning).toContain('En uge har 7 dage')
  })

  it('accepts every answer a week allows, including a part day', () => {
    for (const days of [0, 2.5, 7]) expect(mode(days).invalid, String(days)).toBe(false)
    for (const days of [2.5, 7]) expect(mode(days).warning, String(days)).toBeNull()
    // Zero office days is a possible answer, but five people who never come in contribute no
    // kilometres, so it is reported as an unanswered mode rather than as an impossible one.
    expect(mode(0).unanswered).toBe(true)
    expect(mode(0).warning).toContain('Kontordage pr. uge mangler')
    // 81,6 km each way, twice a day, 5 days, 46 weeks, 6 employees, all of them in this mode.
    expect(mode(5).kmPerYear).toBeCloseTo(81.6 * 2 * 5 * 46 * 6, 6)
  })

  it('treats a negative answer the same way', () => {
    expect(mode(-1).invalid).toBe(true)
  })

  it('leaves an unanswered mode alone', () => {
    const m = mode(null)
    expect(m.invalid).toBe(false)
    expect(m.kmPerYear).toBe(0)
  })
})

describe('a mode with replies but no kilometres', () => {
  // The real survey on dev: 32 employees, 32 replies, 46 work weeks. Elbil holds 26 of the
  // replies with no distance, so its row reads 0 km and the total (from the other two) looks
  // finished while four fifths of the commuting is missing from it.
  const asOnDev = (elbil: Partial<ModeAnswers>): Survey => ({
    id: 's1', label: 'Pendlingsundersøgelse', date: '2025-08-01', employees: 32, responses: 32, workWeeksPerYear: 46,
    modes: {
      'k7-diesel': { respondents: 3, distanceKm: 81.6, officeDaysPerWeek: 5 },
      'k7-benzin': { respondents: 3, distanceKm: 81.6, officeDaysPerWeek: 5 },
      'k7-el': { respondents: 26, distanceKm: null, officeDaysPerWeek: null, ...elbil },
    },
  })
  const run = (elbil: Partial<ModeAnswers> = {}) =>
    surveyResult(asOnDev(elbil), factors, { start: '2025-08-01', end: '2026-07-31' })
  const el = (r: ReturnType<typeof run>) => r.modes.find((m) => m.mode.id === 'k7-el')!

  it('flags the mode, which pending never did', () => {
    const m = el(run())
    // It has a factor and no km, so neither existing flag fires.
    expect(m.factorValue).not.toBeNull()
    expect(m.kmPerYear).toBe(0)
    expect(m.pending).toBe(false)
    expect(m.invalid).toBe(false)
    expect(m.unanswered).toBe(true)
  })

  it('names which box is empty', () => {
    expect(el(run()).warning).toContain('Afstand én vej og kontordage pr. uge mangler')
    expect(el(run({ officeDaysPerWeek: 5 })).warning).toContain('Afstand én vej mangler')
    expect(el(run({ distanceKm: 40 })).warning).toContain('Kontordage pr. uge mangler')
  })

  it('reports the share of replies, which is what tells a problem from a rounding error', () => {
    const r = run()
    expect(r.unansweredRespondents).toBe(26)
    expect(r.unansweredShare).toBeCloseTo(26 / 32, 10)
  })

  it('says nothing once the mode is answered', () => {
    const r = run({ distanceKm: 40, officeDaysPerWeek: 3 })
    expect(el(r).unanswered).toBe(false)
    expect(el(r).warning).toBeNull()
    expect(r.unansweredRespondents).toBe(0)
  })

  it('stays quiet about a mode that is answered but has nobody to scale it to', () => {
    // No employees also gives 0 km, but both answers are there, so this mode has nothing to fix.
    // The missing head count is the survey's own warning, not a complaint about this row.
    const r = surveyResult(
      { ...asOnDev({ distanceKm: 40, officeDaysPerWeek: 3 }), employees: 0 },
      factors,
      { start: '2025-08-01', end: '2026-07-31' },
    )
    expect(el(r).kmPerYear).toBe(0)
    expect(el(r).unanswered).toBe(false)
    expect(el(r).warning).toBeNull()
    expect(r.unansweredRespondents).toBe(0)
  })

  it('leaves a mode nobody answered for alone', () => {
    // No replies, no distance: nothing is missing, that mode simply is not used.
    expect(run().modes.find((m) => m.mode.id === 'k7-bus')!.unanswered).toBe(false)
  })

  it('does not double up with the impossible-office-days warning', () => {
    const m = el(run({ distanceKm: 40, officeDaysPerWeek: 18 }))
    expect(m.invalid).toBe(true)
    expect(m.unanswered).toBe(false)
    expect(m.warning).toContain('En uge har 7 dage')
  })
})

describe("the span a survey's answers cover (ADR 0050)", () => {
  const base = {
    id: 's1', label: 'Pendlingsundersøgelse', employees: 10, responses: 10, workWeeksPerYear: 46,
    modes: { 'k7-benzin': { respondents: 10, distanceKm: 20, officeDaysPerWeek: 5 } },
  }
  const fiscal = { start: '2025-08-01', end: '2026-07-31' }
  const run = (survey: Survey, period = fiscal) => surveyResult(survey, factors, period)

  it('stands for the calendar year of its date when no span is recorded, as before', () => {
    const r = run({ ...base, date: '2025-08-01' })
    expect(r.covers).toEqual({ start: '2025-01-01', end: '2025-12-31' })
    // Five months of 2025 fall in the fiscal year: the share it had before the span existed.
    expect(r.yearShare).toBeCloseTo(yearShare(2025, fiscal), 10)
  })

  it('uses the recorded span instead, which the survey date does not have to sit inside', () => {
    // Taken in August 2025, describing the fiscal year it opens: the whole period, not five months.
    const r = run({ ...base, date: '2025-08-01', coversFrom: '2025-08-01', coversTo: '2026-07-31' })
    expect(r.covers).toEqual({ start: '2025-08-01', end: '2026-07-31' })
    expect(r.yearShare).toBeCloseTo(1, 2)
    expect(r.total).toBeGreaterThan(run({ ...base, date: '2025-08-01' }).total)
  })

  it('counts only the part of the span that falls in the period', () => {
    const r = run({ ...base, date: '2026-01-15', coversFrom: '2026-01-01', coversTo: '2026-12-31' }, fiscal)
    // January to July: seven months of the covered year.
    expect(r.yearShare).toBeCloseTo(212 / 365, 2)
  })

  it('ignores a half-filled or backwards span and falls back to the date', () => {
    for (const patch of [{ coversFrom: '2025-08-01' }, { coversTo: '2026-07-31' }, { coversFrom: '2026-07-31', coversTo: '2025-08-01' }]) {
      const r = run({ ...base, date: '2025-08-01', ...patch })
      expect(r.covers, JSON.stringify(patch)).toEqual({ start: '2025-01-01', end: '2025-12-31' })
    }
  })

  it('calls two surveys duplicates when their spans overlap, whatever years they are dated in', () => {
    // The fiscal year to July 2026 and calendar 2026 share seven months; by date alone, one is a
    // 2025 survey and the other a 2026 survey, and neither looked like a duplicate.
    const c7 = category7([
      { ...base, id: 'a', date: '2025-08-01', coversFrom: '2025-08-01', coversTo: '2026-07-31' },
      { ...base, id: 'b', date: '2026-01-15', coversFrom: '2026-01-01', coversTo: '2026-12-31' },
    ], factors, fiscal)
    expect(c7.duplicateYears).toEqual([2025, 2026])
  })

  it('does not call them duplicates when the spans meet without overlapping', () => {
    const c7 = category7([
      { ...base, id: 'a', date: '2025-08-01', coversFrom: '2025-08-01', coversTo: '2025-12-31' },
      { ...base, id: 'b', date: '2026-01-15', coversFrom: '2026-01-01', coversTo: '2026-07-31' },
    ], factors, fiscal)
    expect(c7.duplicateYears).toEqual([])
    expect(c7.yearsWithoutSurvey).toEqual([])
  })

  it('reports a year no span touches', () => {
    const c7 = category7([
      { ...base, id: 'a', date: '2025-08-01', coversFrom: '2025-08-01', coversTo: '2025-12-31' },
    ], factors, fiscal)
    expect(c7.yearsWithoutSurvey).toEqual([2026])
  })
})
