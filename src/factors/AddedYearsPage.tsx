// Years the company has added to a factor series itself, because the publishing body has released
// its declaration before the app's built-in table has that year (ADR 0052). Adding the year stops
// the carry-forward (ADR 0049) for every location on the series at once.

import { useId, useMemo, useState, type FormEvent } from 'react'
import type { Factor } from '../data/factors'
import { familyOptions, type AddedFactorYear } from '../calc/factorYears'
import { formatFactor } from '../format'
import { newId } from '../newId'
import { useConfirm } from '../confirm'

type Props = {
  /** The factor table with the chosen sources applied, but without the added years */
  factors: readonly Factor[]
  added: readonly AddedFactorYear[]
  setAdded: (next: AddedFactorYear[]) => void
}

export function AddedYearsPage({ factors, added, setAdded }: Props) {
  const id = useId()
  const { confirm, dialog } = useConfirm()
  const options = useMemo(() => familyOptions(factors), [factors])
  const [family, setFamily] = useState('')
  const [year, setYear] = useState('')
  const [value, setValue] = useState('')
  const [source, setSource] = useState('')

  const chosen = options.find((o) => o.family === family)
  const yearNumber = /^\d{4}$/.test(year) ? Number(year) : null
  const taken = chosen !== undefined && yearNumber !== null && chosen.years.includes(yearNumber)
  const number = value.trim() === '' ? null : Number(value.replace(',', '.'))
  const ready = chosen !== undefined && yearNumber !== null && !taken && number !== null && Number.isFinite(number) && number >= 0

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    setAdded([...added, { id: newId(), family, year: yearNumber, value: number, source: source.trim() }])
    setYear('')
    setValue('')
    setSource('')
  }

  const label = (f: string) => options.find((o) => o.family === f)?.label ?? f

  return (
    <>
      {dialog}
      <h2 id={`${id}-heading`}>Tilføjede år</h2>
      <p>
        Et udgivende organ offentliggør ofte sin deklaration, før den er med i appens indbyggede
        tabel. Her tilføjes året til selve serien, så <strong>alle lokationer på serien</strong> får
        tallet med det samme, og den foreløbige fremførsel af sidste år holder op.
      </p>
      <p className="muted">
        Skal én faktors værdi rettes, sker det under Indbygget tabel. Her tilføjes et år, serien slet
        ikke har. Et år, tabellen selv offentliggør, kan ikke overskrives.
      </p>

      {added.length > 0 && (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">År, virksomheden selv har tilføjet</caption>
            <thead>
              <tr>
                <th scope="col">Serie</th>
                <th scope="col" className="num">År</th>
                <th scope="col" className="num">Værdi</th>
                <th scope="col">Kilde</th>
                <th scope="col"><span className="visually-hidden">Handlinger</span></th>
              </tr>
            </thead>
            <tbody>
              {added.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{label(a.family)}</th>
                  <td className="num">{a.year}</td>
                  <td className="num">{formatFactor(a.value)}</td>
                  <td>{a.source || <span className="pending">Mangler kilde</span>}</td>
                  <td>
                    <button
                      type="button"
                      className="link"
                      onClick={async () => {
                        if (!(await confirm(`Fjern ${label(a.family)} ${a.year}?`))) return
                        setAdded(added.filter((x) => x.id !== a.id))
                      }}
                    >
                      Fjern<span className="visually-hidden"> {label(a.family)} {a.year}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form className="card" onSubmit={add} aria-labelledby={`${id}-add`}>
        <p id={`${id}-add`} className="strong">Tilføj et år</p>
        <div className="add-line">
          <div className="field wide">
            <label htmlFor={`${id}-family`}>Serie</label>
            <select id={`${id}-family`} value={family} onChange={(e) => setFamily(e.target.value)} required>
              <option value="">Vælg en serie</option>
              {options.map((o) => <option key={o.family} value={o.family}>{o.label}</option>)}
            </select>
            {chosen && (
              <span className="muted">
                Har {chosen.years.length === 0 ? 'ingen år' : `år ${chosen.years.join(', ')}`}. Enhed: {chosen.unit}.
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${id}-year`}>År</label>
            <input id={`${id}-year`} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2026" required />
            {taken && <span className="warning">Serien har allerede {year}. Ret værdien under Indbygget tabel.</span>}
          </div>
          <div className="field">
            <label htmlFor={`${id}-value`}>Værdi{chosen ? ` (${chosen.unit})` : ''}</label>
            <input id={`${id}-value`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} required />
          </div>
          <div className="field wide">
            <label htmlFor={`${id}-source`}>Kilde</label>
            <input id={`${id}-source`} value={source} onChange={(e) => setSource(e.target.value)} placeholder="fx Elmiks årsdeklaration 2026" />
          </div>
        </div>
        <button type="submit" disabled={!ready}>Tilføj år</button>
      </form>
    </>
  )
}
