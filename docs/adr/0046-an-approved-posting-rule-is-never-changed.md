# 46. An approved posting rule is never changed, only switched off

- **Status:** Accepted
- **Supersedes:** [ADR 0018](0018-companies-can-change-posting-rules-in-the-app.md)
- **Date:** 2026-12-01
- **Decided by:** @mortengad (tech lead), 2026-12-01: "Cant we still keep the approval layer - so
  you can never change anything that has been approved - you can create a new to take over or
  disable it", while settling what Line's simpler rule model does to the approved baseline.

## Context

ADR 0045 let the ESG owner write posting rules in the app. That raised the question of what the 46
approved rules are for, once their author can edit the set freely.

ADR 0018 let a company change an approved rule in place: handling, factor, target category and
reason, with the approved version kept in code and restorable. The table then showed the changed
version, marked *Ændret*, beside the approved handling. Line's complaint about the rules area —
that it is hard to see what actually applies — lands squarely on that: a rule reads as approved
while behaving differently, and the only way to know is to compare two values in a sub-line.

The audit trail was a promise: the approved rule is still in the file, so a change *can* be rolled
back. Nothing enforced that the approved set stayed meaningful.

## Decision

- **An approved rule has two states: on, or off.** It is never edited. `DisabledRule` records the
  rule id, a reason and a date; `withoutDisabled` drops those rules from the book before anything
  else runs.
- **To make an approved rule behave differently, write an own rule that wins first** (ADR 0045) —
  a lower priority number. To stop it applying, switch it off. Both leave the approved rule as it
  was approved.
- **A switched-off rule stays visible**, greyed, with *Slå til* to bring it back and no hit count,
  so what is off is as plain as what is on.
- **Changes written under ADR 0018 are migrated on read**, in both the Dataverse rows and the JSON
  parser: each becomes the approved rule switched off plus an own rule in its place, carrying the
  approved search word, priority and scope — which a change could never alter — so nothing
  reclassifies. Own rules from a migration are `M1`, `M2` …, colliding with neither `Rn` nor `En`.
  Heartland A/S has eight such changes on dev, so this path runs for real.
- **Storage is unchanged**: a switched-off rule is a `hlesg_regel` row with Standardregel set and
  Handling empty. A row with both set is an ADR 0018 change, read and migrated. An own rule has
  Handling and no Standardregel; an exception has neither.
- **The factor on an own rule is now a factor from the table**, not a FaktorID from the register.
  A change under ADR 0018 could already name any factor, so the register would have narrowed what
  the migration could express.

### Rejected

- **Keeping in-place editing beside the new model.** Two ways to alter a rule's behaviour, with
  different audit trails, is the confusion Line reported rather than a fix for it.
- **Deleting approved rules outright.** The approved set is the baseline an auditor reads. Being
  able to turn one off, with a date and a reason, says more than its absence would.
- **Migrating on write instead of read.** Data written by an older build would silently change
  meaning. Reading covers both, and an account that is never saved is never rewritten.

## Consequences

- The rules table reads "Posteringsregler (46, 2 egne, 1 slået fra)". An approved row offers *Slå
  fra*; only an own row offers *Rediger*.
- `PostingRuleEdit` and `withRuleEdits` survive only to read old data, marked deprecated. The
  Posteringsregler editor for approved rules is gone.
- The filter's state option changes from "Ændret for virksomheden" to "Egne regler".
- Nothing in anyone's account reclassifies: the migration is tested against R33 on real seeded
  data, and the full suite passes unchanged in its assertions about totals.
