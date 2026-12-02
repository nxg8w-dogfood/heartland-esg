# 52. A year is added to the factor series, not to the location

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** @mortengad (tech lead), 2026-12-02, relaying the ESG owner: "we need to be able
  to set the actual" — the question ADR 0049 left open, chosen between a year on the series, a
  factor on the location per year, and one factor on the location.

## Context

ADR 0049 made a grid series carry its last published year forward when the publishing body is
late, and say so everywhere the figure is shown. That is right while nobody has the real number.
It is wrong the moment the declaration is on the desk: the app keeps showing a provisional figure
and a banner, and there is no way to enter what was published.

The factor table already lets a factor's value come from another source (ADR 0024): a publication,
an API, or a value typed in. But all of those replace the value of a factor that exists. When
Elmiks publishes its 2026 declaration there is no 2026 row to replace — the family stops at 2025,
which is exactly why the carry-forward was needed.

## Decision

A company can add a year to a factor family by hand: the family, the calendar year, the value in
the family's unit, and where the figure comes from. It joins the family as an ordinary member
covering that whole year, and everything downstream treats it like a published one — `findFactor`
picks it for a line in that year, and `gridChoiceOn` sees the year as covered, so the
carry-forward and its banners stop by themselves.

The year belongs to the **series**, not to a location. Energinet and the grid companies publish per
grid, so one entry serves every location on that series at once, which is both less work and
harder to get inconsistent. A figure that really is specific to one site is a different thing: a
contractual instrument, which is a PPA (ADR 0048), or a single factor's value, which is a source
choice (ADR 0024).

Three rules keep it honest:

- **A published year wins.** A year the table already covers cannot be overwritten by one typed
  in, so a declaration that later reaches the built-in table is never quietly replaced.
- **The year sits in date order** inside its family, because the family's last member is what a
  line falls back on. A year added for 2024 must not become the fallback for 2027.
- **It carries its source**, like any entered factor, and the table says "Mangler kilde" when it
  does not.

## Options rejected

- **A factor on the location, per year.** Right for a site-specific figure, but a late declaration
  is not site-specific: every location in the municipality would need the same number typed in
  again, and nothing would keep them equal.
- **One factor on the location.** Simplest to build, but it never says which year the figure
  belongs to, so it silently applies to next year too and goes stale without a word.
- **Shipping the year in the built-in table instead.** That is the right place once a figure is
  public, and it still happens — but it needs a release, and the ESG owner cannot wait for one to
  close a period.
- **Letting the carry-forward stand.** Rejected by the ESG owner's own words: the provisional
  figure is a stopgap, not an answer.

## Consequences

- `hlesg_faktoraar` stores the added years per company, audited like every other table.
- A year added for a family the app does not know, or for a year already published, is dropped
  when the account is read — the app cannot use either.
- The group page builds each company's factor table from its own added years, so one company's
  entry does not leak into another's figures.
