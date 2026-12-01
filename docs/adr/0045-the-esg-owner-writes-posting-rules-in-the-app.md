# 45. The ESG owner writes posting rules in the app

- **Status:** Accepted
- **Date:** 2026-12-01
- **Decided by:** @mortengad (tech lead), 2026-12-01: "Line is the ESG owner - and it should be
  possible for her to manage the rules", after Line asked how to make a posting rule instead of an
  exception and found she could not.

## Context

ADR 0015 built the rules engine around two parties: an ESG owner who approves the posting rules,
and a company that applies them. ADR 0018 let the company adjust an approved rule — handling,
factor, target category and reason — while the search word, priority and scope stayed as approved.
Neither allowed a new posting rule.

That division does not match this deployment. Line is the ESG owner. The seeded rules in
`src/data/scope3Rules.ts` are her own work, moved into code during the rebuild, so the app was
telling its author she needed someone else's approval to add a rule.

The practical effect: an *undtagelse* was the only rule she could create. That is also why the word
is confusing — an exception is in practice "your own rule", and it is the wrong tool for a rule
that should run by priority across accounts.

## Decision

- A posting rule can be written in the app: `OwnPostingRule`, stored per company in
  `ledger.ownRules`, with the same shape as a seeded rule plus `own` and `editedOn`.
- `withOwnRules` merges them with the seeded ones **by priority** into one list, so the first
  matching rule still wins and own rules are not a separate pass. A new rule starts after every
  seeded one, so it cannot silently pre-empt an approved rule.
- An own rule is edited in full — search word, priority, scope, handling, factor, target category,
  reason — and can be deleted. A seeded rule keeps the ADR 0018 limits and can still be restored.
- An own rule whose id matches a seeded one replaces it, so a seeded rule can be rewritten outright
  rather than only adjusted. Ids are `E1`, `E2` … so this never happens by accident.
- The factor is a FaktorID from the spend factor register (ADR 0015), as for the seeded rules.
- Where it is stored: the existing `hlesg_regel` table, with **no schema change**. A row is told
  apart by two columns it already has — an exception has neither Handling nor Standardregel, a
  change to a seeded rule has both, an own rule has Handling and no Standardregel. The search word
  and scope go in Betingelser, which holds a rule's matching criteria as JSON.

### Rejected

- **A new column for the search word.** It would need `dataverse:apply` against every environment
  and would make the ADR 0020 deploy gate fail until it ran. The existing columns already
  discriminate, so the change buys nothing.
- **A separate table for own rules.** Same lifecycle, same shape and the same ordering as the
  seeded rules; two tables would have to be merged on read anyway.
- **Letting an own rule pick any factor from the table.** `classify` resolves a posting rule's
  factor through the register (`factorFor`). Widening that is a larger change, and the register is
  exactly the set of spend factors a posting rule can use. If a factor outside it is needed, that
  is a follow-up.
- **Removing the seeded rules and making them all editable rows.** The seeded set is the approved
  baseline and its diffs are reviewable in git. Overriding by id gives the same reach without
  giving up that history.

## Consequences

- The Posteringsregler table lists seeded and own rules together in priority order, headed
  "Posteringsregler (47, 1 egne)". Own rows are marked "egen regel" and offer Slet.
- Nothing changes for an account that already works: with no own rules, `withOwnRules` returns the
  book unchanged.
- The naming question stays open. An exception still runs before the account rules and a posting
  rule after, which is a real difference, but "undtagelse" versus "posteringsregel" does not convey
  it. That is for the session Line asked for.
