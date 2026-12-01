// The filter row above a spend table on a Scope 3 category page. The same fields everywhere, so
// kategori 1 and the other spend categories are filtered the same way.

import { useId } from 'react'
import { emptySpendFilter, isSpendFiltered, type SpendFilter, type SpendOption } from '../calc/spendFilter'
import { formatNumber } from '../format'

type Props = {
  filter: SpendFilter
  setFilter: (f: SpendFilter) => void
  options: { groups: SpendOption[]; statuses: SpendOption[]; sources: SpendOption[] }
  /** What the type dropdown is called here, e.g. "Indkøbstype" */
  groupLabel: string
  /** How many rows the filter leaves, and how many there are */
  shown: number
  total: number
}

export function SpendFilterFields({ filter, setFilter, options, groupLabel, shown, total }: Props) {
  const id = useId()
  const set = (patch: Partial<SpendFilter>) => setFilter({ ...filter, ...patch })
  const choice = (o: SpendOption) => <option key={o.value} value={o.value}>{o.label} ({o.count})</option>

  return (
    <>
      <div className="location-settings" role="search" aria-label={`Filtrer ${groupLabel.toLowerCase()}`}>
        <div className="field wide">
          <label htmlFor={`${id}-search`}>Søg</label>
          <input id={`${id}-search`} type="search" value={filter.search} onChange={(e) => set({ search: e.target.value })} aria-describedby={`${id}-hint ${id}-count`} />
          <span id={`${id}-hint`} className="muted">Type, sektor eller beskrivelse. Flere ord skal alle passe.</span>
        </div>
        <div className="field">
          <label htmlFor={`${id}-group`}>{groupLabel}</label>
          <select id={`${id}-group`} value={filter.group} onChange={(e) => set({ group: e.target.value })}>
            <option value="">Alle</option>
            {options.groups.map(choice)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-status`}>Status</label>
          <select id={`${id}-status`} value={filter.status} onChange={(e) => set({ status: e.target.value as SpendFilter['status'] })}>
            <option value="">Alle</option>
            {options.statuses.map(choice)}
          </select>
        </div>
        {options.sources.length > 1 && (
          <div className="field">
            <label htmlFor={`${id}-source`}>Kilde</label>
            <select id={`${id}-source`} value={filter.source} onChange={(e) => set({ source: e.target.value })}>
              <option value="">Alle</option>
              {options.sources.map(choice)}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor={`${id}-from`}>Fra dato</label>
          <input id={`${id}-from`} type="date" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-to`}>Til dato</label>
          <input id={`${id}-to`} type="date" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <button type="button" className="secondary" onClick={() => setFilter(emptySpendFilter)} disabled={!isSpendFiltered(filter)}>
          Nulstil filtre
        </button>
      </div>
      <p id={`${id}-count`} className="muted" role="status">
        {shown === total
          ? `${formatNumber(total, 0)} ${total === 1 ? 'linje' : 'linjer'}.`
          : `${formatNumber(shown, 0)} af ${formatNumber(total, 0)} linjer passer på filtrene.`}
        {shown !== total && ' Totalen nedenfor er for hele kategorien, ikke kun de viste linjer.'}
      </p>
    </>
  )
}
