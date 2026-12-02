# 48. A PPA covers a quantity, market-based only

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** Line Høgh Norvang (ESG owner), 2026-12-02: "under locations we need to be able to
  add a PPA (power purchase agreement) to reduce the co2 output - BUT ONLY FOR MARKETBASED (should
  be able to upload documentation)"; coverage model chosen by @mortengad (tech lead) the same day.

## Context

A location already had a *PPA* market instrument: choosing it applied `f-s2-el-ppa` (0 kg CO2e/kWh)
to **all** of that location's market-based electricity. That is only right when the agreement
covers the whole site. A PPA that covers 400 of 600 MWh zeroed all 600, and the GHG Protocol's
Scope 2 Guidance is explicit that a contractual instrument applies to the MWh it covers, with the
residual mix for the rest. Scope 2 market-based is the figure most likely to be quoted outside the
company, so an under-count there is the expensive kind.

Documentation could not be attached to anything on Scope 2: documents existed for investments,
Scope 3 lines and commuting surveys only.

## Decision

- **A PPA is its own record on a location**: name, period, covered kWh, factor and a source. A
  location can have several, and each can carry documents (the contract, the cancellation
  statement).
- **Market-based only.** Covered kWh use the agreement's factor; the remainder uses the location's
  instrument. Location-based is untouched — it reports the grid the electricity physically came
  from, whatever was bought contractually.
- **The factor defaults to 0** — a PPA with cancelled certificates — but it is a field, because a
  PPA without them is not zero and the figure then comes from the contract. An agreement with no
  factor leaves market-based pending rather than counting at zero.
- **Coverage is a share of every line, not whole lines in date order.** A share needs no rule about
  which kWh were covered first, which the contract does not state either, and it gives the same
  answer however the bills happen to be split. Two agreements blend by what each covers. More
  contracted than consumed caps at everything, and the page says so.
- **An agreement is pro-rated into the period by days**, so a contract running July–June counts
  half in a calendar year.
- **Storage**: `hlesg_ppa` parented to the company with a lookup to the location, and
  `hlesg_ppadokument` parented to the PPA — a table may have only one parental relationship, so a
  PPA's documents need their own table as lines' and surveys' do.

### Rejected

- **Keeping the all-or-nothing instrument.** It is the under-count. The option should be retired
  from the picker and an existing one read as full coverage, which is what it meant.
- **Covering whole lines in date order.** It needs an allocation rule the contract does not supply,
  and the answer would change if a bill were split in two.
- **Letting a PPA reduce location-based too.** It is the one thing Line was explicit about, and the
  Scope 2 Guidance agrees: dual reporting exists precisely so the physical and contractual views
  stay separate.

## Consequences

- A location using the old PPA instrument keeps counting as before until it is moved to an
  agreement with a quantity. Until then it may be under-counting; nothing in the app says so.
- **This cannot be deployed from a developer machine.** The two tables must be created with
  `npm run dataverse:apply` and then bound with the Power Apps CLI, which regenerates
  `dataSourcesInfo`, the models, the services and `deploy/<env>/power.config.json`. Until that
  runs, the branch does not build against the generated types and the ADR 0020 deploy gate fails.
  Both steps need an account that is an application user in the environment.
