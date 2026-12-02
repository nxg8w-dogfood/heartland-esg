// The manual-handling control for one table of postings: the dropdown, and the factor picker it
// opens. A manual action goes before every rule (docs/adr/0015), so this is the last word on a
// posting that no rule gets right.
//
// It is shared because the same control belongs on the Scope 3 category pages, not only on
// Kontoplan: that is where you see a posting in the category it lands in.

import { useEffect, useId, useRef, useState } from 'react'
import type { ClassifiedPosting, ManualAction } from '../calc/ledger'
import type { Factor } from '../data/factors'
import { FactorPicker } from './ManualHandling'
import { factorLabel } from './factorLabel'

/**
 * The dropdown and the picker it opens, for one table of postings. `setManual` stores or clears
 * the action; the picker opens under the table and gives focus back to the row it came from.
 */
export function useManualHandling(
  factors: readonly Factor[],
  setManual: (postingId: string, action: ManualAction | null) => void,
) {
  const id = useId()
  const [picking, setPicking] = useState<ClassifiedPosting | null>(null)
  const returnTo = useRef<string | null>(null)
  const close = () => {
    returnTo.current = picking ? `${id}-${picking.posting.id}` : null
    setPicking(null)
  }
  useEffect(() => {
    if (picking || !returnTo.current) return
    document.getElementById(returnTo.current)?.focus()
    returnTo.current = null
  }, [picking])

  const select = (c: ClassifiedPosting) => {
    const p = c.posting
    return (
      <>
        <label className="visually-hidden" htmlFor={`${id}-${p.id}`}>Manuel handling for postering {p.account}, {p.date}</label>
        <select
          id={`${id}-${p.id}`}
          value={c.hit.kind === 'manual' ? (c.status === 'excluded' ? 'exclude' : c.factorId ?? '') : 'rules'}
          onChange={(e) => {
            const v = e.target.value
            if (v === 'rules') setManual(p.id, null)
            else if (v === 'exclude') setManual(p.id, { postingId: p.id, type: 'exclude', factorId: null, category: null, reason: 'Manuelt ekskluderet' })
            else if (v === 'search') setPicking(c)
          }}
        >
          <option value="rules">Følg reglerne</option>
          <option value="exclude">Ekskluder</option>
          {c.hit.kind === 'manual' && c.factorId && (
            <option value={c.factorId}>Tag: {factorLabel(factors, c.factorId)}</option>
          )}
          <option value="search">Tag med faktor…</option>
        </select>
      </>
    )
  }

  const picker = picking && (
    <FactorPicker
      key={picking.posting.id}
      posting={picking}
      factors={factors}
      onCancel={close}
      onPick={(factorId) => {
        const p = picking.posting
        setManual(p.id, { postingId: p.id, type: 'tag', factorId, category: picking.category ?? 1, reason: 'Manuelt tagget' })
        close()
      }}
    />
  )

  return { select, picker }
}
