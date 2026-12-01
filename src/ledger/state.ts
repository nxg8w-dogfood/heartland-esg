import type { ImportBatch, ManualAction, OwnPostingRule, Posting, PostingRuleEdit, Rule } from '../calc/ledger'

/** Everything the Kontoplan screen holds. In memory for now; Dataverse later. */
export type LedgerState = {
  postings: Posting[]
  imports: ImportBatch[]
  rules: Rule[]
  /** Changes to the seeded posting rules, at most one per rule */
  ruleEdits: PostingRuleEdit[]
  /** Posting rules written in the app (ADR 0045), merged with the seeded ones by priority */
  ownRules: OwnPostingRule[]
  /** The manual action per posting id; the latest one wins */
  manual: Record<string, ManualAction>
}

export const emptyLedger: LedgerState = { postings: [], imports: [], rules: [], ruleEdits: [], ownRules: [], manual: {} }
