# 44. Kontoplan shows the included postings that await a factor

- **Status:** Accepted
- **Date:** 2026-12-01
- **Decided by:** Line Høgh Norvang (ESG owner), 2026-12-01: "Der står, at der mangler
  emissionsfaktor her i Scope 3.1, men der er ingen punkter i «utagget»" and "Der er nogle
  periodiseringer, hvor der står «ingen faktor». De er altså «ekskluderet» uden at have status
  som «ekskluderet»".

## Context

ADR 0036 gives a posting one of three statuses: included, excluded or untagged. That says whether
a posting counts in the climate account. It says nothing about whether the account can actually be
calculated from it.

An exception of type *tag* takes the factor the user chose, and the factor is optional — the rule
editor warns "Vælg en faktor — ellers afventer posteringerne" and saves anyway. The same happens
when the chosen factor is in the table without a value ("Afventer indtastning"). Either way the
posting is `included` with no usable factor: Scope 3 shows the line as **Afventer** and counts 0,
while Kontoplan counted it among **Medtaget** and no tile or filter could find it.

Both of Line's observations are that one gap. The postings she means are accruals
(*periodiseringer*) caught by a tag exception with no factor: effectively excluded, counted as
included, and invisible from the page where she works.

## Decision

- A posting **awaits a factor** when it is included and its factor is missing, gone from the table
  or still without a value (`src/calc/awaitsFactor.ts`).
- Kontoplan's **Medtaget** tile carries a note, "N afventer faktor", the way **Utagget** already
  notes how many were handled by hand.
- The **Status** filter gains "Afventer faktor", so the postings can be listed, narrowed by
  account or rule, and fixed.
- The Status column reads "Medtaget — afventer faktor", in the pending style, instead of a bare
  "Medtaget".

### Rejected

- **A fourth status.** Status is what the rules decided (ADR 0036) and the three cover the
  account. Awaiting a factor is a property of the result, not a decision; a fourth value would
  also have to be stored, migrated and handled everywhere status is.
- **Reclassifying them as Udeladt.** It would change the account without anyone deciding to. For
  an accrual that may well be right, but it is the ESG owner's call, posting by posting or by
  giving the exception a factor — not a code change.
- **Refusing to save a tag exception without a factor.** Choosing the factor later is a real way
  of working, and the editor already warns. The defect was that nothing surfaced the result.

## Consequences

- No number in the climate account changes. The tiles still sum to the total, because the note
  counts a subset of Medtaget rather than adding a fourth box.
- `filterPostings` now takes the factor table's values, since the new status depends on them.
- Line can find the postings from Kontoplan and decide each one: give the exception a factor, or
  exclude it.
