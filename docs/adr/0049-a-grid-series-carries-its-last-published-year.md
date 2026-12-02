# 49. A grid series carries its last published year forward, visibly

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** @mortengad (tech lead), 2026-12-02, relaying the ESG owner: for Energinet lines
  in a year with no factor, "we should be able to use last years numbers until the new numbers are
  released (not every year)" and "we need to be able to set the actual" — decided automatically,
  "but must be very visible".

## Context

Energinet publishes the municipal declaration (*Miljødeklaration per kommune*) once a year, months
into the following year: the 2025 figures were published in May 2026. Until then a municipality has
no figure for the running year.

ADR 0012 and ADR 0031 said a series is used only for dates it covers, and outside them the next
level down is used — "never another year's value". For Aarhus that meant electricity on
31.12.2025 used Elmiks Aarhus 2025 (0,07477 kg/kWh) and on 01.01.2026 used Elmiks DK1 2026
(0,0693), because DK1 carries a projection for every year while the municipality does not. The
ESG owner read that as the app correcting itself mid-year, and the basis for one location changed
twice: once in January to the price area, and again in May when the declaration landed.

Falling back to a less specific series is not wrong in itself, but it is the larger change: a
different publisher, a different method and a different geography, where carrying the same
municipality's previous year keeps everything but the year.

## Decision

A grid series keeps its own identity across a year it has not published yet, and carries its last
published year's value forward. Specificity decides before coverage: the municipality's series is
preferred for 2026 even though it stops at 2025, instead of dropping to the price area.

The carry-forward is bounded to **one year** (`CARRY_FORWARD_YEARS`). A publisher is late by
months, not by a decade; a series whose last figure is older than that has been discontinued, and
falls through to the next level exactly as before.

Nothing about this is silent. `gridChoiceOn` returns whether the year was carried,
`Scope2LineResult.carriedYears` carries it to the line, and `Scope2Summary.carried` lists it per
location and year. The Scope 2 page states it above the totals — naming each location, the year
borrowed from and the value — marks the location-based tile "Foreløbig", and repeats it on the
line. The reader is told the figure will change when the declaration is published.

## Options rejected

- **Drop to the price area, as before.** What the ESG owner reported as a defect: it changes the
  location's publisher, method and geography to avoid changing its year, and reverses itself
  months later.
- **Carry forward without saying so.** The figure is provisional and will change. An accounting
  figure that quietly stands on last year's factor is worse than a visible gap.
- **Ask each time, or a switch per location.** Rejected by the decision above: automatic, but
  visible. A per-location override is a question of its own ("set the actual") and is not settled
  here — `customFactor` already overrides the series for a line.
- **Carry forward indefinitely.** A series that stopped in 2025 would still be used in 2036. One
  year distinguishes a late publisher from a discontinued series.

## Consequences

Scope 2's location-based total for a year whose declaration is not out is explicitly provisional,
and changes when the declaration is added to the factor list. Each such location, year and borrowed
value is named on the page, so the change is expected rather than a surprise. A line with its own
`customFactor` is untouched: an explicit factor already wins.

Amends ADR 0012 and ADR 0031, which said never to use another year's value. It does not change
which series a location uses in a year that *is* published.
