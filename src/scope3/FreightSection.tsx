import { Fragment, useId, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { emptySpendFilter, filterSpendRows, spendFilterOptions, type SpendFilter } from '../calc/spendFilter'
import { SpendFilterFields } from './SpendFilterFields'
import { ActivityLinesSection } from '../activity/ActivityLinesSection'
import type { ActivityLine } from '../calc/activity'
import { category4Groups, category4SpendGroups, type Category4 } from '../calc/scope3'
import type { SpendLine } from '../calc/spend'
import type { Factor } from '../data/factors'
import { formatDate, formatNumber } from '../format'
import { FactorCell } from '../factors/FactorCell'
import { lineFactorChoice } from '../factors/choice'
import { newId } from '../newId'
import { AddSpendForm } from './PurchasesSection'
import { useRowDocuments } from '../documents/useRowDocuments'

type Props = {
  cat4: Category4
  lines: ActivityLine[]
  setLines: Dispatch<SetStateAction<ActivityLine[]>>
  spendLines: SpendLine[]
  setSpendLines: Dispatch<SetStateAction<SpendLine[]>>
  factors: readonly Factor[]
  defaultDate: string
}

/** Category 4: inbound freight by tonne-km, and courier and parcels by spend. */
export function FreightSection({ cat4, lines, setLines, spendLines, setSpendLines, factors, defaultDate }: Props) {
  const id = useId()
  const hidden = spendLines.length - cat4.courier.length
  const docs = useRowDocuments('line', 'linjen', 'fakturaen')
  const lineName = (date: string) => `kurérlinje, ${formatDate(date)}`
  const [filter, setFilter] = useState<SpendFilter>(emptySpendFilter)
  const options = useMemo(() => spendFilterOptions(cat4.courier), [cat4.courier])
  /** The filter narrows what is listed; the total below the table stays the category's own. */
  const shownCourier = useMemo(() => filterSpendRows(cat4.courier, filter), [cat4.courier, filter])
  return (
    <>
      {docs.dialog}
      <ActivityLinesSection
        title="Kategori 4 — upstream transport og distribution"
        groups={category4Groups}
        factors={factors}
        summary={cat4.freight}
        lines={lines}
        setLines={setLines}
        defaultDate={defaultDate}
        emptyText="Ingen fragt i perioden."
        documentExample="fragtbrevet eller transportørens opgørelse"
      />

      <section aria-labelledby={`${id}-courier`}>
        <h3 id={`${id}-courier`}>Kurér og pakkelevering</h3>
        {cat4.courier.length > 0 && (
          <SpendFilterFields filter={filter} setFilter={setFilter} options={options} groupLabel="Type" shown={shownCourier.length} total={cat4.courier.length} />
        )}
        {cat4.courier.length > 0 && (
          <div className="table-wrap">
            <table>
              <caption className="visually-hidden">Kurér og pakkelevering i perioden</caption>
              <thead>
                <tr>
                  <th scope="col">Dato</th>
                  <th scope="col">Beskrivelse</th>
                  <th scope="col" className="num">Beløb i perioden</th>
                  <th scope="col" className="num">Faktor</th>
                  <th scope="col" className="num">tCO2e</th>
                  <th scope="col"><span className="visually-hidden">Handlinger</span></th>
                </tr>
              </thead>
              <tbody>
                {shownCourier.map((r) => (
                  <Fragment key={r.line.id}>
                  <tr>
                    <td>
                      {formatDate(r.line.date)}
                      {r.line.dateTo && r.line.dateTo > r.line.date && <> – {formatDate(r.line.dateTo)}</>}
                    </td>
                    <td>{r.line.description}</td>
                    <td className="num">{r.line.amount === null ? '—' : `${formatNumber(r.line.amount * r.share, 0)} ${r.line.currency}`}</td>
                    <td className="num"><FactorCell value={r.factorValue} factor={r.factor} custom={r.line.customFactor != null} regulation={{ result: r.deflation, value: r.regulatedFactorValue }} choice={lineFactorChoice(r.line, r.group.factorId, factors, setSpendLines, `kurérlinje, ${formatDate(r.line.date)}`)} /></td>
                    <td className="num strong">
                      {r.pending ? <span className="pending">Afventer</span> : formatNumber(r.tCO2e, 3)}
                      {r.warning && <span className="sub warning-text">{r.warning}</span>}
                    </td>
                    <td>
                      <div className="row-actions">
                        {docs.toggle(r.line.id, lineName(r.line.date))}
                        <button type="button" className="link" onClick={async () => { if (await docs.confirmDelete(r.line.id, lineName(r.line.date))) setSpendLines((ls) => ls.filter((l) => l.id !== r.line.id)) }} aria-label={`Slet ${lineName(r.line.date)}`}>
                          Slet
                        </button>
                      </div>
                    </td>
                  </tr>
                  {docs.panel(r.line.id, lineName(r.line.date), 6)}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={4}>Kategori 4 i alt (fragt og kurér)</th>
                  <td className="num strong">{formatNumber(cat4.total, 3)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {hidden > 0 && <p className="muted">{hidden === 1 ? '1 linje ligger' : `${hidden} linjer ligger`} uden for perioden og vises ikke, men er ikke slettet.</p>}
        <AddSpendForm
          defaultDate={defaultDate}
          groups={category4SpendGroups}
          label="Tilføj kurér og pakker"
          groupLabel="Type"
          onAdd={(line) => setSpendLines((ls) => [...ls, { ...line, id: newId() }])}
        />
      </section>
    </>
  )
}
