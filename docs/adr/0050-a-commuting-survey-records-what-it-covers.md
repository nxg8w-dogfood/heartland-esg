# 50. A commuting survey records the span it covers, not just its date

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** @mortengad (tech lead), 2026-12-02, relaying the ESG owner: "when adding a
  pendling survey we need to define the period for that survey — one thing is survey date, an
  other the period the survey covers".

## Context

A survey carried one date, and that date decided everything: the survey stood for the calendar year
it was dated in and counted for the days of that year inside the reporting period.

Those are two different facts. Heartland's year runs August to July, and a survey taken in
August 2025 describes the year it opens — but dated 2025-08-01 it stood for calendar 2025, so only
five months of it counted, and 2026 was reported as a year with no survey. A survey can also cover
a quarter, or be run late and describe the year before.

## Decision

A survey records `coversFrom` and `coversTo` alongside its `date`, which now means only when the
survey was taken. The answers are counted for the days their span shares with the reporting period,
over the days in the calendar year the span starts in — so an annual rate scales as it did, and a
span that is exactly a calendar year gives the same answer as before.

With either end missing, or the span backwards, the survey falls back to the calendar year of its
date. Every survey stored before this change therefore keeps the figure it had, and the page says
so rather than leaving it implicit: *"Dækker fra og til er ikke udfyldt, så svarene regnes for hele
2025."*

Two consequences follow for category 7, both of which the old model could not express:

- **Duplicates are overlapping spans**, not equal years. A survey covering August 2025–July 2026
  and one covering calendar 2026 share seven months and double-count them, though one is dated 2025
  and the other 2026, and neither looked like a duplicate before.
- **A year without a survey is a year no span touches.** A partly covered year is reported by the
  share on each survey instead of being called missing.

## Options rejected

- **Keep the date alone and infer the span from the reporting period.** The survey would mean
  something different in each period it is read in, and nothing would record what was actually
  asked of whom.
- **Require the span on every survey.** It would invalidate every stored survey and force the ESG
  owner to restate history before the app would calculate. The fallback costs one sentence.
- **A fiscal-year switch per survey instead of two dates.** Does not cover a quarter, a survey run
  late, or a span that is not a whole year.

## Consequences

`hlesg_pendling` gains `hlesg_daekkerfra` and `hlesg_daekkertil` (both optional). A survey written
before them reads back without the fields at all, so a round trip returns what went in.

The ESG owner can now record a survey that covers the fiscal year, and category 7 stops reporting
the second half of that year as uncovered. Where a survey covers less than a year, the uncovered
part is visible rather than quietly annualised across it.
