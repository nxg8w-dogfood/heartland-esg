import type { DisabledRule, ImportBatch, ManualAction, OwnPostingRule, Posting, Rule } from '../calc/ledger'

/** Everything the Kontoplan screen holds. In memory for now; Dataverse later. */
export type LedgerState = {
  postings: Posting[]
  imports: ImportBatch[]
  rules: Rule[]
  /** Posting rules written in the app (ADR 0045), merged with the approved ones by priority */
  ownRules: OwnPostingRule[]
  /** Approved rules switched off (ADR 0046). An approved rule is never edited, only on or off. */
  disabledRules: DisabledRule[]
  /** The manual action per posting id; the latest one wins */
  manual: Record<string, ManualAction>
}

export const emptyLedger: LedgerState = { postings: [], imports: [], rules: [], ownRules: [], disabledRules: [], manual: {} }
