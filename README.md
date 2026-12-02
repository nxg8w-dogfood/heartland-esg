# Heartland ESG

A tool used to measure co2 emissions on a company

## Running it

Heartland ESG is being rebuilt as a [Power Apps code app](https://learn.microsoft.com/power-apps/developer/code-apps/overview):
React and TypeScript built with Vite, with Dataverse behind it. Why is in
[docs/adr/0001](docs/adr/0001-rebuild-as-power-apps-code-app.md).

### Prerequisites

- Node.js 24 (LTS) and npm
- Git

### Run it locally

```bash
npm ci
npm run dev
```

Vite prints a local URL. Until Dataverse is in place (ADR 0005), data is kept as a draft in your browser. This runs the UI on its own, outside Power Platform, which is
enough for UI work and for the calculation engine in `src/calc/`.

Plate lookups on the Bilpark page (under Scope 1) answer with example data in `npm run dev`, because the real
lookup goes through a connector that only exists inside Power Platform (ADR 0009). The page says
which plates it knows. Inside Power Apps, until the connector is set up
(`connectors/motorapi/README.md`), cars are entered by hand.

### Check your change

These are the same steps CI runs on every pull request:

```bash
npm run lint
npm test
npm run build
```

Use `npm run test:watch` to rerun tests while you work.

### Update the ESG owner's rules

Spend-based tagging uses the ESG owner's `kontoregler.csv` and `posteringsregler.csv` (ADR 0015).
They aren't committed; the app reads `src/data/scope3Rules.ts`, which is generated from them.
When the ESG owner sends new versions, regenerate it on a branch and review the diff:

```bash
node scripts/scope3-rules-seed.ts <path>/kontoregler.csv <path>/posteringsregler.csv
```

The script stops on a column or value it doesn't recognise, rather than guessing.
A posting is only ever included or excluded (ADR 0036): the files' *Medtag – review* is read as
*Medtag*, and *Afventer* as *Udelad*.

A company can also change a posting rule's handling, factor and category on **Kontoplan →
Regler → Posteringsregler → Rediger** (ADR 0018). Kontoplan has three tabs: *Posteringer*
(import and the posting list), *Regler* (the ESG owner's rules) and *Undtagelser* (the
company's own), each rule table with its own filters. That change is the company's own; the approved
rule stays in the file and can be restored. Account rules change only through the file.

### Category 15 from the group's consolidation system

The ESG owner can fill category 15 from the group's consolidation system instead of typing each
holding (ADR 0017, **Proposed**): **Scope 3 → Kategori 15 → Importér fra koncernsystemet**.

Export one measure at a time, with the companies as rows and periods as columns, and keep the
header block the system writes (`Account Internal` says which measure the file holds):

| Measure in `Account Internal` | What it fills |
| --- | --- |
| Ownership Percentage | Ejerandel (%), and which holdings are category 15 at all |
| Net Turnover | Omsætning (DKK); the credit is negated |
| Investment Amount | Investering (DKK), the basis for amount × sector factor (ADR 0022) |

The cube's **company table** works too (ADR 0025): one row per company with an `OrganizationID`
column, and a column per measure whose heading names the month (`Revenue juli 2026 (DKK)`,
`Ejerandel juli 2026`, `Investment Amount juli 2026 (DKK)`). Companies are matched on
OrganizationID, revenue is taken as positive, and each holding keeps its OrganizationID and
BusinessArea. A workbook with a summary sheet and one sheet per measure can be added as it is.
Each new holding gets the EXIOBASE sector factor of its business area (ADR 0026,
`src/data/businessAreaFactors.ts`). Those factors have no values until they're entered from
EXIOBASE on **Faktorer**.

Add the files one at a time, pick the period, and check the preview before importing. Only
holdings of 50 % or less are imported; the rest are consolidated in Scope 1 and 2. Imported
holdings stay *Mangler data* until a factor (kg CO2e per EUR) is chosen.

Each holding is dated on the last day of the period and covers the 12 months up to that date
(ADR 0023). Pick **July** for Heartland's fiscal year August–July; a YTD export of another month
covers less than 12 months and is flagged. A company bought or sold during those 12 months gets
**Ejet fra** / **Ejet til** on its holding, and counts only for the days it was owned (ADR 0027).
The import doesn't set them; the cube has no acquisition or sale date. Revenue and the amount
invested are converted from DKK to EUR at the ECB's reference rate on the holding's date, and each
holding shows the rate and its date (ADR 0028).

Each holding has a **Dokumentation** list for the files behind its figures, such as the company's
own ESG report (ADR 0029). Files are saved in Dataverse the moment they're added, up to 128 MB
each, and can be downloaded or deleted from the holding. Deleting a holding deletes its documents.
Documents need Dataverse, so `npm run dev` on its own doesn't offer them.

The lines in Scope 3 categories 1, 4, 5 and 6 have documents too, behind a **Dokumenter** button
on each line, and so does each commuting survey in category 7 (ADR 0035). They're kept in tables of
their own, `hlesg_linjedokument` and `hlesg_pendlingsdokument`, and deleted with their line or
survey.

### Update the exchange rates

Spend lines are converted at the exchange rate on their date (ADR 0016), from a table of the
ECB's daily euro reference rates in `src/data/exchangeRates.ts`.

Every Monday the `exchange-rates` workflow regenerates the table, pushes any change to
`chore/exchange-rates` and runs CI on it. GitHub Actions isn't allowed to open pull requests in
this repository, so it opens an issue labelled `exchange-rates`, assigned to the code owner,
with an *Open the pull request* link (the run's summary has it too). Open the pull request from
it, review it and merge it like any other change. While the rates wait, later runs update the
same issue and comment on it; the first run after they're on main closes it. If a pull request
is already open, the workflow updates it. Before
closing a reporting period, run it by hand: **Actions → exchange-rates → Run workflow**. To
update the table locally instead:

```bash
node scripts/exchange-rates.ts
```

A line dated after the table's last day uses the fixed rate in `src/data/currencies.ts` and says
so; a currency with no fixed rate (GBP, USD, NOK) is left pending until the table is updated.

### A declaration is published before the app has the year

Energinet and the grid companies publish their declarations months into the following year, so a
series often has no figure for the running year. Until it does, the series carries its last
published year forward and says so on every screen that shows the figure (ADR 0049).

When the declaration lands, add the year under **Faktorer → Tilføjede år**: the series, the year,
the value in the series' unit, and where the figure comes from. It joins the family as that year,
every location on the series uses it at once, and the provisional banners stop (ADR 0052). A year
the built-in table already publishes cannot be overwritten there — change a single factor's value
under **Indbygget tabel** instead.

Shipping the year in `src/data/` is still the right place once a figure is public; adding it in the
app is what closes a period without waiting for a release.

### Update the Net Price Index

Spend factors are index-regulated from their factor year (EXIOBASE: 2021, ADR 0033) to each
line's year with Danmarks Statistik's Net Price Index, table PRIS05 (ADR 0030). The factor is
regulated, not the amount; Faktorer → Indeksregulering lists the regulated factors (ADR 0034). The yearly averages are in
`src/data/netPriceIndex.ts`. When DST publishes a new year's average (January), refresh the
file and open a pull request:

```bash
npm run npi
```

Until then, lines in the new year use the latest published average and say so.

### Update the electricity factors per municipality

A location's location-based electricity factor is its municipality's (ADR 0031). It is computed
from Energi Data Service into `src/data/municipalityGrid.ts`. When Energinet finalises a year
(spring), regenerate the file with every year to keep, and open a pull request:

```bash
npm run municipality-grid 2022 2023 2024 2025
```

Energi Data Service limits requests, so the script waits when told to and can take 20 minutes.
Years without a municipality figure use the price area's (DK1/DK2).

### Run it inside Power Platform

This needs a Power Platform environment with code apps enabled. The
[Power Apps CLI](https://learn.microsoft.com/power-apps/developer/code-apps/reference/cli)
is a dev dependency, so `npx pa` runs the project's pinned version:

```bash
npx pa app init --display-name "Heartland ESG" --environment-id <environment-id>
npx pa app run
```

Open the URL labelled **Local Play** in the browser profile you use for the Power Platform
tenant. `pa app init` writes `power.config.json` for your own environment. It's git-ignored;
the shared environments' configs live in `deploy/`. `npm run dev` prints the same Local Play URL
once `power.config.json` exists.

Inside Power Apps the app stores everything in Dataverse, in the `hlesg_` tables (ADR 0005).
Opened directly at http://localhost:5173 it can't reach Dataverse, so it falls back to the
browser draft. The services in `src/generated/` (and `.power/`) are generated by
`npx pa app add data-source --connector dataverse --table <table>`; don't edit them by hand,
and regenerate them when a table changes.

Fetching consumption from Eloverblik and Varmeoverblik (Scope 2, ADR 0011) calls those APIs from
the browser. Inside Power Apps that's blocked until an environment admin adds
`https://api.eloverblik.dk` and `https://api.varmeoverblik.dk` to `connect-src` in the
environment's
[code-app Content Security Policy](https://learn.microsoft.com/power-apps/developer/code-apps/how-to/content-security-policy).
`npm run dev` in a plain browser needs no change.

### Deploy

Deploys run from `.github/workflows/deploy.yml`, never from a laptop:

- **dev** deploys on every push to `main`.
- **test** and **prod** deploy when started by hand: **Actions → deploy → Run workflow**.
  To send prod exactly what was checked on test, give that commit's SHA (see
  [docs/deploy.md](docs/deploy.md#promote-a-tested-commit-to-prod)).

Each environment needs a one-time setup first (a Power Platform environment, a service
principal and a GitHub environment). Until then its deploy run warns and deploys nothing.
The setup steps are in [docs/deploy.md](docs/deploy.md). The reasoning is in ADR 0003.

### Saving and deleting large data

A ledger import is thousands of records, one Dataverse request each. Saves run one at a time, a
few records at a time, and retry when Dataverse turns a request away for its service protection
limits (ADR 0005). Deleting is the same: every row that goes is deleted itself, children before
parents, rather than leaving the work to Dataverse's parental cascade, which runs asynchronously
and took under two hours on an import of 18,802 postings while the app reported it saved
(ADR 0019). So deleting a large import takes about as long as importing it, shows the same
progress, and can be run again if it is interrupted.

### Dataverse tables

The tables are defined in `src/dataverse/schema.ts` and created with a script (ADR 0007). It
creates missing tables and columns, and never changes or deletes existing ones. Sign in to the
environment's tenant with the Azure CLI, check what it would do with `--dry-run`, then apply:

```bash
az login --tenant <tenant-id>
npm run dataverse:apply -- --url https://<org>.crm4.dynamics.com --dry-run
npm run dataverse:apply -- --url https://<org>.crm4.dynamics.com
```

Dev is shared with branches that aren't merged yet. If the dry run would remove privileges on a
table that a branch added, apply only the tables and columns with `--no-roles`, so that branch's
access stays.

A new table is also a data source of the app. `npx pa app add data-source --connector dataverse
--table <name>` adds it to `.power/schemas/appschemas/dataSourcesInfo.ts`, and the deploy config
in `deploy/<env>/power.config.json` needs the same entry. A test checks that every table in the
schema is in both.

The app selects every column in the schema when it loads, so an environment that is behind the
code fails to load entirely. The deploy checks for that before it publishes and stops if anything
is missing (ADR 0020). To ask the same question yourself, without changing anything:

```bash
npm run dataverse:check -- --url https://<org>.crm4.dynamics.com
```

The same script creates the security roles and keeps their privileges in step with
`src/dataverse/roles.ts`. Each company in the group gets its own business unit and owner team
(ADR 0006):

```bash
npm run dataverse:company -- --url https://<org>.crm4.dynamics.com --name "Heartland A/S"
```

You need the System Administrator role in the environment.

### Layout

| Path | What it is |
| --- | --- |
| `src/calc/` | Emission calculations as plain TypeScript, with tests next to them. No UI, no Power Platform dependencies. |
| `src/data/factors.ts` | The emission factor table, copied value for value from the original app, plus the DK1/DK2 electricity factors (ADR 0012). `municipalities.ts` maps each municipality to its price area. |
| `src/scope1/`, `src/scope2/`, `src/scope3/`, `src/factors/` | The Scope 1, 2 and 3 screens, and the factor table, including the years a company adds to a series itself (ADR 0052). |
| `src/utility/` | Fetching monthly electricity (Eloverblik) and district-heating (Varmeoverblik) consumption, called from the Scope 2 screen (ADR 0011), and creating locations from fetched meters (ADR 0012). |
| `src/ledger/` | The Kontoplan screen: importing ledger postings (CSV or XLSX, see ADR 0004) and tagging them by rules (`RulesSection.tsx` shows and edits the exceptions and posting rules), and the postings section the Scope 3 category pages show. |
| `src/calc/importFile.ts` | Reading a picked CSV or XLSX file as cells, shared by the ledger import and the group export import (ADR 0004, 0017). `groupExport.ts` reads the consolidation system's layout. |
| `src/data/scope3Rules.ts`, `src/data/spendFactorRegister.ts` | The ESG owner's account and posting rules, and the register mapping each FaktorID to a factor and EXIOBASE sector (ADR 0015). The rules file is generated; see *Update the ESG owner's rules*. |
| `src/calc/exchangeRates.ts`, `src/data/exchangeRates.ts` | Exchange rates on a line's date: the lookup, and the ECB's daily rates generated by `scripts/exchange-rates.ts` (ADR 0016). |
| `src/vehicles/` | The Bilpark screen, a page under Scope 1 (`#/scope1/bilpark`): the company's diesel and petrol cars, looked up by plate through MotorAPI (ADR 0009). The km-to-litres calculation is in `src/calc/vehicles.ts`. |
| `connectors/motorapi/` | The MotorAPI custom connector and the API Management policy that adds the key from Key Vault, with setup steps (ADR 0009). |
| `infra/motorapi/` | Bicep for the plate-lookup proxy: API Management, the Entra app registrations, Key Vault access and a budget (ADR 0009). |
| `src/group/` | The Koncern screen: the group's companies, ownership shares, each company's fiscal periods (ADR 0013) and summary (ADR 0006). The period picked in the header is what every page reports on. |
| `src/dataverse/`, `scripts/dataverse-*.ts` | The Dataverse tables and security roles as code, and the scripts that set them up in an environment (ADR 0007). |
| `src/storage/` | Saving and loading the group and each company's account (`GroupStore`): Dataverse inside Power Apps (`dataverse/`), and a browser draft locally. |
| `src/generated/`, `.power/` | Generated by the Power Apps CLI for the Dataverse tables. Don't edit. |
| `src/brand/` | The HEARTLAND Design System tokens (`tokens.css`) and logotype (ADR 0008). |
| `src/index.css` | The app's styles, built only on the `--hl-*` tokens. |
| `src/App.tsx`, `src/pages.ts` | The app shell, and the pages it links to. Scope 3 has its own pages under `#/scope3/` (overview, one per calculated category, settings last), listed in `src/scope3/subpages.ts`. Scope 1 has two, the emission lines and Bilpark, listed in `src/scope1/subpages.ts`; the old `#/bilpark` address is redirected there (`movedHash` in `src/pages.ts`). |
| `docs/adr/` | Architecture decisions. |
| `deploy/<env>/power.config.json` | Per-environment app config used by the deploy workflow. |
| `.github/workflows/ci.yml` | Lint, test, build and dependency audit (`npm run audit`: high and critical advisories fail, apart from those waived in `docs/waivers.md`), plus a gitleaks scan of the full history. |
| `.github/workflows/deploy.yml` | Publishes the app to dev, test or prod. |
| `.github/workflows/exchange-rates.yml` | Weekly: regenerates the exchange-rate table onto `chore/exchange-rates` and runs CI on it, ready for a pull request (ADR 0016). |

## Working here

This repository was started through aiG8way. The agreed brief is in `CLAUDE.md` / `AGENTS.md`;
the security controls that apply are in `SECURITY.md`.

Guardrails this project carries:

- **README with run instructions** — Every repository opens with a README that states what the project is, how to run it locally, and how to deploy it. A newcomer should be productive without asking anyone.
- **Automated tests run on every pull request** — A test suite exists and CI blocks a merge when it fails. Coverage targets are per-project; the non-negotiable part is that the suite runs unattended.
- **Protected default branch** — No direct pushes to the default branch. Changes land through a pull request with at least one review.
- **CI builds the project from a clean checkout** — The pipeline installs, lints, tests and builds from scratch. "Works on my machine" is not a build.
- **Deployment is automated per environment** — Deploys are triggered from the pipeline, not from a laptop, and each environment has its own configuration.
- **No secrets in source control** — Secrets live in Key Vault or environment configuration. The repository is scanned for committed credentials and the scan blocks the merge.
- **Dependency and vulnerability scanning** — Dependencies are scanned on a schedule, and known-vulnerable versions are patched inside the agreed window.
- **Authorisation checked server-side** — Permissions are enforced in the backend. Hiding a button in the UI is presentation, never protection.
- **License and ownership declared** — The repository states its licence and the owning team, so it is clear who maintains it and on what terms it may be reused.
- **Architecture decisions recorded** — Significant technical decisions are written down as short ADRs in docs/adr/, including the options rejected and why.

## Licence and ownership

Proprietary, all rights reserved. Copyright © 2026 Heartland A/S. See `LICENSE`.
Maintained by @mortengad (see `.github/CODEOWNERS`).
