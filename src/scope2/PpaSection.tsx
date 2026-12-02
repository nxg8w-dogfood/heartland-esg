// The power purchase agreements on one location. They reduce market-based only: location-based
// reports the grid the electricity physically came from, whatever was bought contractually
// (GHG Protocol Scope 2 Guidance, ADR 0048).

import { useId, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import type { Coverage, Ppa } from '../calc/ppa'
import { formatDate, formatNumber } from '../format'
import { newId } from '../newId'
import { useConfirm } from '../confirm'
import { useRowDocuments } from '../documents/useRowDocuments'

type Props = {
  locationId: string
  ppas: readonly Ppa[]
  setPpas: Dispatch<SetStateAction<Ppa[]>>
  coverage: Coverage
  /** The location's electricity in the period, so the cover can be shown against it */
  electricityKWh: number
}

const blank = (locationId: string): Ppa => ({
  id: newId(), locationId, name: '', from: '', to: '',
  // Zero is the usual figure — a PPA with cancelled certificates — but it has to be confirmed.
  coveredKWh: null, factorValue: 0, reference: '',
})

export function PpaSection({ locationId, ppas, setPpas, coverage, electricityKWh }: Props) {
  const id = useId()
  const [draft, setDraft] = useState<Ppa | null>(null)
  const { confirm, dialog } = useConfirm()
  const docs = useRowDocuments('ppa', 'aftalen', 'kontrakten eller annulleringsopgørelsen')
  const mine = ppas.filter((p) => p.locationId === locationId)
  const name = (p: Ppa) => p.name || 'PPA'

  return (
    <div className="ppa-section">
      {dialog}
      {docs.dialog}
      <h4 id={`${id}-heading`}>Power purchase agreements</h4>
      <p className="muted">
        En PPA dækker en mængde el og tæller <strong>kun i market-based</strong>. Den dækkede del
        bruger aftalens faktor; resten bruger lokationens instrument. Location-based er uberørt —
        den viser den el, der fysisk kom fra nettet.
      </p>

      {mine.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <caption className="visually-hidden">Aftaler på lokationen</caption>
              <thead>
                <tr>
                  <th scope="col">Aftale</th>
                  <th scope="col">Periode</th>
                  <th scope="col" className="num">Dækket (kWh)</th>
                  <th scope="col" className="num">Faktor</th>
                  <th scope="col">Kilde</th>
                  <th scope="col"><span className="visually-hidden">Handlinger</span></th>
                </tr>
              </thead>
              <tbody>
                {mine.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">{name(p)}</th>
                    <td>{p.from ? formatDate(p.from) : '—'} – {p.to ? formatDate(p.to) : '—'}</td>
                    <td className="num">{p.coveredKWh === null ? <span className="pending">Mangler</span> : formatNumber(p.coveredKWh, 0)}</td>
                    <td className="num">
                      {p.factorValue === null ? <span className="pending">Mangler</span> : `${formatNumber(p.factorValue, 5)} kg/kWh`}
                    </td>
                    <td>{p.reference}</td>
                    <td>
                      <div className="row-actions">
                        {docs.toggle(p.id, name(p))}
                        <button
                          type="button"
                          className="link"
                          onClick={async () => {
                            if (!(await confirm(`Slet aftalen ${name(p)}?`))) return
                            setPpas((ps) => ps.filter((x) => x.id !== p.id))
                          }}
                        >
                          Slet<span className="visually-hidden"> {name(p)}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted" role="status">
            {coverage.share === 0
              ? 'Ingen af periodens elforbrug er dækket.'
              : `Dækker ${formatNumber(coverage.coveredKWh, 0)} af ${formatNumber(electricityKWh, 0)} kWh (${formatNumber(coverage.share * 100, 1)} %) i perioden.`}
            {coverage.capped && ' Der er aftalt mere, end der er brugt, så dækningen er sat til alt.'}
            {coverage.factorValue === null && coverage.share > 0 && ' En aftale mangler en faktor, så market-based afventer.'}
          </p>
        </>
      )}

      {draft === null ? (
        <p><button type="button" onClick={() => setDraft(blank(locationId))}>Tilføj PPA</button></p>
      ) : (
        <PpaForm
          ppa={draft}
          onSave={(p) => { setPpas((ps) => [...ps, p]); setDraft(null) }}
          onCancel={() => setDraft(null)}
        />
      )}
      {mine.map((p) => docs.panel(p.id, name(p), 6))}
    </div>
  )
}

function PpaForm({ ppa, onSave, onCancel }: { ppa: Ppa; onSave: (p: Ppa) => void; onCancel: () => void }) {
  const id = useId()
  const [p, setP] = useState(ppa)
  const set = (patch: Partial<Ppa>) => setP((x) => ({ ...x, ...patch }))
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')))
  const ready = p.from !== '' && p.to !== '' && p.to >= p.from

  return (
    <form
      className="card"
      aria-labelledby={`${id}-title`}
      onKeyDown={(e) => { if (e.key === 'Escape') onCancel() }}
      onSubmit={(e: FormEvent) => { e.preventDefault(); onSave({ ...p, name: p.name.trim(), reference: p.reference.trim() }) }}
    >
      <p id={`${id}-title`} className="strong">Ny PPA</p>
      <div className="location-settings">
        <div className="field wide">
          <label htmlFor={`${id}-name`}>Navn</label>
          <input id={`${id}-name`} value={p.name} autoFocus onChange={(e) => set({ name: e.target.value })} placeholder="fx Vindpark Kriegers Flak" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-from`}>Fra</label>
          <input id={`${id}-from`} type="date" required value={p.from} onChange={(e) => set({ from: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-to`}>Til</label>
          <input id={`${id}-to`} type="date" required value={p.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-kwh`}>Dækket (kWh)</label>
          <input id={`${id}-kwh`} inputMode="decimal" value={p.coveredKWh ?? ''} onChange={(e) => set({ coveredKWh: num(e.target.value) })} aria-describedby={`${id}-kwh-hint`} />
          <span id={`${id}-kwh-hint`} className="muted">For hele aftalens periode.</span>
        </div>
        <div className="field">
          <label htmlFor={`${id}-factor`}>Faktor (kg CO2e/kWh)</label>
          <input id={`${id}-factor`} inputMode="decimal" value={p.factorValue ?? ''} onChange={(e) => set({ factorValue: num(e.target.value) })} aria-describedby={`${id}-factor-hint`} />
          <span id={`${id}-factor-hint`} className="muted">Nul med annullerede certifikater; ellers fra kontrakten.</span>
        </div>
        <div className="field wide">
          <label htmlFor={`${id}-ref`}>Kilde</label>
          <input id={`${id}-ref`} value={p.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="fx PPA-kontrakt, annullerede certifikater 2026" />
        </div>
      </div>
      <div className="dialog-actions">
        <button type="submit" disabled={!ready}>Gem</button>{' '}
        <button type="button" className="secondary" onClick={onCancel}>Annullér</button>
      </div>
    </form>
  )
}
