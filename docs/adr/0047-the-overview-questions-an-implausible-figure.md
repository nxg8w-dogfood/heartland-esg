# 47. The overview questions an implausible figure

- **Status:** Accepted
- **Date:** 2026-12-01
- **Decided by:** @mortengad (tech lead), 2026-12-01, after Heartland A/S was found reporting
  450.910.474 tCO2e for 2025 and nothing in the app had said a word about it.

## Context

Heartland A/S shows 450.910.474 tCO2e for 2025 and 624.904.027 for 2026, with Scope 1 at 18.231
and Scope 2 at 57.973 — figures for a heavy industrial emitter, not a Danish property and
investment business.

Every conversion on the path was checked and is correct: activity lines divide by 1.000, the spend
path was confirmed against a real line (3.918 EUR × 0,09425 kg/EUR = 0,369 tCO2e), category 15
converts DKK to EUR and divides by 1.000 at the total, revenue's thousands storage (ADR 0024) is
symmetric, and the group aggregation sums tonnes without re-scaling.

So the arithmetic is right and the inputs are wrong — most likely a thousandfold unit error, of
which there are several plausible sources: a group export in t.kr. read as kroner, a consumption
in MWh read as kWh, an investee's own emissions in tonnes read as kg.

The app has no opinion about the size of its own output. A wrong input passes through every
correct conversion and arrives as a wrong total that looks as finished as a right one. The existing
*Fuldstændighed* list is about data that is **missing**; nothing watches data that is **present and
absurd**.

## Decision

- `implausibleTotals` (`src/calc/plausibility.ts`) returns the figures worth a second look. The
  Oversigt page shows them in a **Tjek tallene** section above *Fuldstændighed*, and says plainly
  that the figures still count until someone corrects them.
- Each warning names three things: the number, **what it would mean in the real world**, and what
  to look at first. The middle one is what makes it a judgement a reader can make in a second
  rather than a nag.
- Category 15 is checked **per holding**, not only in total: one wrong investee disappears inside a
  category sum.
- The thresholds are a smell test, not a rule. Each sits an order of magnitude above anything this
  group plausibly reports and three below what the matching thousandfold error produces:

  | Check | Limit | What the limit is |
  | --- | --- | --- |
  | An investee's revenue | 100 mia. kr. | Larger than nearly every Nordic company |
  | One category 15 holding | 100.000 tCO2e | A mid-sized industrial plant |
  | Scope 1 | 10.000 tCO2e | About 4 million litres of diesel |
  | Scope 2 | 10.000 tCO2e | About 135 GWh of electricity |
  | Scope 3 | 1.000.000 tCO2e | A small national sector |

### Rejected

- **Blocking the figure, or leaving it out of the total.** The app does not know the number is
  wrong, only that it is surprising. Removing it would make a quiet error into a silent one.
- **An intensity check (kg CO2e per krone).** It would not catch this: a revenue that is a thousand
  times too large leaves the intensity exactly right. The magnitude is the only signal.
- **Putting it in the existing Fuldstændighed list.** That list is what is missing. Mixing present
  but suspect data into it weakens both.
- **Thresholds relative to the group's own size.** There is no reliable measure of that in the
  account, and a group whose figures are already wrong would move its own goalposts.

## Consequences

- Heartland A/S will show a warning per implausible holding as soon as someone opens Oversigt in a
  period where the figures fall, which is how this should have surfaced weeks ago.
- The thresholds will need revisiting if a genuinely large company is added to the group. They are
  constants in one file, with the reasoning next to each.
- Passing the check proves nothing. It is a smell test, and the ADR says so where the limits live.
