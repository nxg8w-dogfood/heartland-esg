// Filters for the spend tables on the Scope 3 category pages (kategori 1, 2, 4 and 6). All
// filters combine (AND); an empty value doesn't filter. The numeric columns are not filtered:
// an amount or a factor is read down the column, not picked from a list.

import type { SpendResult } from './spend'

/** What a row contributes: it counts, it awaits a factor or a rate, or its group is left out. */
export type SpendRowStatus = 'counts' | 'pending' | 'excluded'

export const spendRowStatusLabels: Record<SpendRowStatus, string> = {
  counts: 'Tæller med',
  pending: 'Afventer',
  excluded: 'Ekskluderet',
}

export const spendRowStatus = (r: Pick<SpendResult, 'excluded' | 'pending'>): SpendRowStatus =>
  r.excluded ? 'excluded' : r.pending ? 'pending' : 'counts'

export type SpendFilter = {
  /** Words that must all appear in the type, sector or description (any case) */
  search: string
  /** A SpendGroup id, or '' */
  group: string
  status: SpendRowStatus | ''
  /** Where the line came from: 'ledger' (Fra kontoplan) or 'manual', or '' */
  source: string
  /** ISO dates, inclusive. A line that ends before `from` or starts after `to` is left out. */
  from: string
  to: string
}

export const emptySpendFilter: SpendFilter = { search: '', group: '', status: '', source: '', from: '', to: '' }

export const isSpendFiltered = (f: SpendFilter) => Object.values(f).some((v) => v.trim() !== '')

/**
 * A row's own dates. A line can span a period (dateTo), so it is in range when the span overlaps
 * the range at all — filtering a year must not hide a line that runs across its start.
 */
const overlaps = (line: SpendResult['line'], from: string, to: string) => {
  const start = line.date
  const end = line.dateTo && line.dateTo > start ? line.dateTo : start
  if (!start) return !from && !to
  if (from && end < from) return false
  if (to && start > to) return false
  return true
}

export function filterSpendRows<R extends SpendResult & { source?: string }>(rows: readonly R[], f: SpendFilter): R[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((r) => {
    if (f.group && r.group.id !== f.group) return false
    if (f.status && spendRowStatus(r) !== f.status) return false
    if (f.source && (r.source ?? '') !== f.source) return false
    if ((f.from || f.to) && !overlaps(r.line, f.from, f.to)) return false
    if (words.length) {
      const text = `${r.group.label} ${r.group.sector} ${r.line.description ?? ''}`.toLowerCase()
      if (!words.every((w) => text.includes(w))) return false
    }
    return true
  })
}

export type SpendOption = { value: string; label: string; count: number }

const tally = (m: Map<string, SpendOption>, value: string, label: string) => {
  const o = m.get(value)
  if (o) o.count++
  else m.set(value, { value, label, count: 1 })
}

/** The choices for each dropdown, from the rows themselves, with how many each has. */
export function spendFilterOptions(rows: readonly (SpendResult & { source?: string })[]): {
  groups: SpendOption[]
  statuses: SpendOption[]
  sources: SpendOption[]
} {
  const groups = new Map<string, SpendOption>()
  const statuses = new Map<string, SpendOption>()
  const sources = new Map<string, SpendOption>()
  for (const r of rows) {
    // A row from the ledger is grouped by its account (konto-210003), so the dropdown names the
    // account number too: that is what the reader looks a posting up by.
    const account = /^konto-(.+)$/.exec(r.group.id)?.[1]
    tally(groups, r.group.id, account && account !== 'ukendt' ? `${account} — ${r.group.label}` : r.group.label)
    const s = spendRowStatus(r)
    tally(statuses, s, spendRowStatusLabels[s])
    if (r.source) tally(sources, r.source, r.source === 'ledger' ? 'Fra kontoplan' : 'Indtastet')
  }
  const statusOrder = ['counts', 'pending', 'excluded']
  return {
    groups: [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'da')),
    statuses: [...statuses.values()].sort((a, b) => statusOrder.indexOf(a.value) - statusOrder.indexOf(b.value)),
    sources: [...sources.values()].sort((a, b) => a.label.localeCompare(b.label, 'da')),
  }
}
