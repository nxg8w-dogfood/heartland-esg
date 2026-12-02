// What one posting is handled as, by hand: follow the rules, leave it out, or tag it with a
// factor of its own. A manual action goes before every rule (docs/adr/0015), so this is the last
// word on a posting that no rule gets right.
//
// It lives here rather than on Kontoplan because the same control belongs on the Scope 3 category
// pages: that is where you see a posting in the context of the category it lands in, and where
// Line asked to be able to exclude one or give it its own factor.

import { useId } from 'react'
import { fitsAmount } from '../calc/factorSearch'
import { FactorSearchList } from '../factors/FactorSearch'
import type { ClassifiedPosting } from '../calc/ledger'
import type { Factor } from '../data/factors'
import { formatDate } from '../format'

/** Picks the factor to tag one posting with, from the whole factor table. */
export function FactorPicker({ posting, factors, onPick, onCancel }: {
  posting: ClassifiedPosting; factors: readonly Factor[]; onPick: (factorId: string) => void; onCancel: () => void
}) {
  const id = useId()
  const p = posting.posting
  return (
    <section className="card" aria-labelledby={`${id}-h`} onKeyDown={(e) => { if (e.key === 'Escape') onCancel() }}>
      <h3 id={`${id}-h`}>Tag med faktor</h3>
      <p className="muted">
        Postering {p.account}{p.date ? `, ${formatDate(p.date)}` : ''}{p.text ? `, ${p.text}` : ''}. Går forud for kontoreglen og alle andre regler.
      </p>
      <FactorSearchList factors={factors} fits={fitsAmount} misfit="Ikke pr. beløb" selectedId={posting.factorId ?? ''} onPick={onPick} />
      <div className="actions">
        <button type="button" className="secondary" onClick={onCancel}>Annullér</button>
      </div>
    </section>
  )
}
