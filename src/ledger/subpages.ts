/**
 * Kontoplan's own pages: the posting list, importing a file, the approved rules, and the company's
 * own exceptions. Each has an address under `#/kontoplan/`, like Faktorer's.
 *
 * Import is its own page because it is done a few times a year, while the posting list is read and
 * worked in constantly: the file chooser and the list of past imports sat above the postings and
 * pushed them down the page every time.
 */
export const ledgerSubpages = [
  { id: 'posteringer', label: 'Posteringer' },
  { id: 'import', label: 'Import' },
  { id: 'regler', label: 'Regler' },
  { id: 'undtagelser', label: 'Undtagelser' },
] as const

export type LedgerSubpageId = (typeof ledgerSubpages)[number]['id']

/** The address of a Kontoplan page; the postings are Kontoplan's own address. */
export const ledgerHref = (id: LedgerSubpageId) => (id === 'posteringer' ? '#/kontoplan' : `#/kontoplan/${id}`)

/** The sub-page that `#/kontoplan/<id>` points at, or the postings when it points at none. */
export function ledgerSubpageFromHash(hash: string): LedgerSubpageId {
  const [, sub] = hash.replace(/^#\/?/, '').split('/')
  return ledgerSubpages.find((p) => p.id === sub)?.id ?? 'posteringer'
}
