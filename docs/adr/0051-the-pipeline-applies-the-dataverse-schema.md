# 51. The pipeline applies the Dataverse schema, by hand and from main

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** @mortengad (tech lead), 2026-12-02, after PR #157 merged with two new columns and
  its dev deploy stopped at the schema gate with nobody able to run the apply.

## Context

ADR 0007 keeps the Dataverse schema as code and applies it with `npm run dataverse:apply`. ADR 0020
makes the deploy refuse to publish when an environment is missing a column the app selects, because
the app would fail to load entirely.

Together they leave a gap. The gate is right — it stopped a broken deploy today, and dev kept
running the previous version — but the fix needed a person with write rights in the environment,
running a script from their laptop. That is the one thing the guardrails say deployment must not
depend on, and in practice nobody could: the identity available had metadata read rights only
(`WhoAmI` → 403, "The user is not a member of the organization"). A merged, reviewed schema change
sat undeployable.

Meanwhile the deploy's own service principal already authenticates to the same environment and
already reads its metadata, which is how the gate ran at all.

## Decision

`.github/workflows/dataverse-apply.yml` runs `npm run dataverse:apply` with the deploy's service
principal. It is deliberately narrow:

- **Started by hand only.** No `push` trigger: a schema change reaching an environment is a
  decision, not a side effect of merging.
- **From `main` only**, like the deploy — a run from any other branch fails and changes nothing, so
  only reviewed schema is applied.
- **Dry run on by default.** The default run reports what it would create and changes nothing, so
  the destructive-looking option requires unticking a box.
- **The environment's protection rules apply** (`environment:` is the chosen environment), so prod
  waits for its reviewer exactly as a prod deploy does.
- **It shares the deploy's concurrency group**, so an apply and a deploy never run against one
  environment at the same time.
- **It proves the result** by running the deploy's own `dataverse:check` afterwards, so a green run
  means the environment has everything the app reads.

What it can do is bounded by the apply script, which is additive: tables, columns and lookups are
created when missing; nothing existing is changed or deleted; a column whose type differs is
reported, not touched; only an undersized file column is raised (ADR 0042). It cannot drop a column
or a table, so it cannot destroy data.

## Options rejected

- **Leave it to a person with rights.** The status quo, and the reason a reviewed change sat
  undeployable. It also means production schema changes happen from a laptop, against the
  guardrails.
- **Apply automatically as part of the deploy.** Then merging a schema change silently alters an
  environment, and the gate that caught today's problem would never fire. The separation is the
  safeguard.
- **Grant a person's account write rights in each environment.** Needed anyway for other work, but
  it does not make deployment repeatable, auditable or reviewable.
- **Dev only.** Tempting, since dev is where this hurts — but test and prod hit the same wall with
  no path at all, and the protection rules already make prod deliberate.

## Consequences

Who can change an environment's schema is now: anyone who can dispatch a workflow on `main`, for
dev and test; for prod, that plus its environment reviewers. Every run is recorded in the Actions
log with who started it, which environment, and what it changed — better evidence than a laptop run
left no trace of.

The service principal must have rights to create tables and columns in each environment. Where it
does not, the run fails with the API's own error, which `docs/deploy.md` explains.

A schema change now reaches an environment in two reviewed steps — apply, then deploy — and the
deploy's error message names the workflow to run.
