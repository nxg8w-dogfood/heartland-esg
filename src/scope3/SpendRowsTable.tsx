// A spend category's lines from the ledger, filtered the same way as kategori 1. Used where every
// line comes from a posting and there is nothing to edit on the row: the factor and the category
// are decided by the rules on Kontoplan, so the row only reports what they gave.

import { useMemo, useState } from 'react'
import { emptySpendFilter, filterSpendRows, spendFilterOptions, type SpendFilter } from '../calc/spendFilter'
import type { SpendResult } from '../calc/spend'
import { formatDate, formatNumber } from '../format'
import { FactorCell } from '../factors/FactorCell'
import { SpendFilterFields } from './SpendFilterFields'

type Props = {
  rows: readonly SpendResult[]
  /** For the table's caption, e.g. "Kapitalgoder i perioden" */
  caption: string
  /** The category's own total, which the filter never changes */
  total: number
  totalLabel: string
}

export function SpendRowsTable({ rows, caption, total, totalLabel }: Props) {
  const [filter, setFilter] = useState<SpendFilter>(emptySpendFilter)
  const options = useMemo(() => spendFilterOptions(rows), [rows])
  const shown = useMemo(() => filterSpendRows(rows, filter), [rows, filter])
  if (rows.length === 0) return null

  return (
    <>
      <SpendFilterFields filter={filter} setFilter={setFilter} options={options} groupLabel="Finanskonto" shown={shown.length} total={rows.length} />
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Dato</th>
              <th scope="col">Finanskonto</th>
              <th scope="col">Beskrivelse</th>
              <th scope="col" className="num">Beløb i perioden</th>
              <th scope="col" className="num">I faktorens valuta</th>
              <th scope="col" className="num">Faktor</th>
              <th scope="col" className="num">tCO2e</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.line.id}>
                <td>
                  {formatDate(r.line.date)}
                  {r.line.dateTo && r.line.dateTo > r.line.date && <> – {formatDate(r.line.dateTo)}</>}
                </td>
                <td>
                  {r.group.label}
                  <span className="sub">{r.group.sector}</span>
                </td>
                <td>{r.line.description}</td>
                <td className="num">
                  {r.line.amount === null ? '—' : `${formatNumber(r.line.amount * r.share, 0)} ${r.line.currency}`}
                  {r.share < 1 && <span className="sub">{formatNumber(r.share * 100, 0)} % af linjen</span>}
                </td>
                <td className="num">
                  {r.excluded ? '—' : r.amountInFactorCurrency === null ? '—' : `${formatNumber(r.amountInFactorCurrency, 0)} ${r.factorCurrency}`}
                </td>
                <td className="num">
                  {r.excluded ? (
                    <span className="muted">{r.group.excluded}</span>
                  ) : (
                    <FactorCell
                      value={r.factorValue}
                      factor={r.factor}
                      custom={r.line.customFactor != null}
                      regulation={{ result: r.deflation, value: r.regulatedFactorValue }}
                    />
                  )}
                </td>
                <td className="num strong">
                  {r.excluded ? <span className="muted">Ekskluderet</span> : r.pending ? <span className="pending">Afventer</span> : formatNumber(r.tCO2e, 3)}
                  {r.warning && <span className="sub warning-text">{r.warning}</span>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={6}>{totalLabel}</th>
              <td className="num strong">{formatNumber(total, 3)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
