import { useId, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { currencyRates } from '../data/currencies'
import { dailyRates } from '../data/exchangeRates'
import type { Factor } from '../data/factors'
import type { Period } from '../calc/dates'
import { appRates, type DkkRate } from '../calc/exchangeRates'
import { importedBatches, type ImportedBatch } from '../calc/groupExport'
import { cat15Href, cat15Tabs, type Cat15TabId } from './subpages'
import { coverLabel, fitsInvestment, investmentResult, type Category15, type Investment, type InvestmentBasis, type InvestmentResult } from '../calc/investments'
import { deflationNote, deflationWarning, noDeflation, type Deflation } from '../calc/spend'
import { factorLabel } from '../factors/label'
import { FactorSearchSelect } from '../factors/FactorSearch'
import { formatDate, formatFactor, formatNumber } from '../format'
import { newId } from '../newId'
import { NumberField } from '../ui'
import { useConfirm } from '../confirm'
import { useDocumentList } from '../storage/documents'
import { DocumentsPanel } from '../documents/DocumentsPanel'
import { InvestmentsImport } from './InvestmentsImport'
import { findInvestments, groupInvestments, largestEmitters, previousYear, type InvestmentSort, type PreviousYear } from '../calc/investmentHistory'

const blank = (date: string): Investment => ({
  id: newId(), date, company: '', ownershipPct: null, accountingMethod: 'Other investments', climateMethod: 'Investment-specific method',
  dataSource: '', basis: 'CO2e', totalKgCO2e: null, revenueDKK: null, revenueLocal: null, localCurrency: 'DKK', rateLocalToDKK: null,
  investmentDKK: null, factorKgPerEUR: null, factorSource: '', country: '',
})

type Props = {
  cat15: Category15
  investments: Investment[]
  setInvestments: Dispatch<SetStateAction<Investment[]>>
  period: Period
  /** The company's factor table: the spend factors per EUR are offered for revenue */
  factors: readonly Factor[]
  /** Index regulation of spend factors, which applies to the EUR amounts here too */
  deflation?: Deflation
  /** Which of kategori 15's tabs to show: the investments, or importing a holdings file */
  tab?: Cat15TabId
}

/** A holding estimated with a factor that has none of any kind: what the bulk choice fills in. */
const withoutFactor = (i: Investment) => i.basis !== 'CO2e' && !i.factorId && i.factorKgPerEUR === null

export function InvestmentsSection({ cat15, investments, setInvestments, period, factors, deflation = noDeflation, tab = 'investeringer' }: Props) {
  const defaultDate = period.end
  const id = useId()
  const options = factors
  const counted = new Set(cat15.rows.map((r) => r.investment.id))
  const update = (invId: string, patch: Partial<Investment>) =>
    setInvestments((is) => is.map((i) => (i.id === invId ? { ...i, ...patch } : i)))
  const { confirm, dialog } = useConfirm()
  const documents = useDocumentList('investment')
  /** Deleting a holding deletes its documents too (the lookup cascades), so the question says so. */
  const andDocuments = (ids: ReadonlySet<string>, whose: 'Dens' | 'Deres') => ([...ids].some((i) => documents.count(i) > 0) ? ` ${whose} dokumenter slettes også.` : '')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<InvestmentSort>('list')
  const results = investments.map((inv) => investmentResult(inv, appRates, period, factors, deflation))
  const shown = findInvestments(results, query, sort)
  // Grouped by where each holding stands, so the ones that are not done are at the top instead of
  // scattered through 80 cards. Off while sorting by emissions, where the order is the point.
  const [grouped, setGrouped] = useState(true)
  const groups = groupInvestments(shown, counted)
  // Also the Import tab's count, so a past import is visible without opening the tab.
  const batches = importedBatches(investments)
  const byStage = grouped && sort === 'list'
  const card = (result: InvestmentResult) => {
    const inv = result.investment
    return (
        <InvestmentCard
          key={inv.id}
          result={result}
          lastYear={previousYear(inv, investments, appRates, factors, deflation)}
          options={options}
          counted={counted.has(inv.id)}
          onChange={(patch) => update(inv.id, patch)}
          onDelete={async () => {
            if (await confirm(`Slet ${inv.company || 'investeringen'}?${andDocuments(new Set([inv.id]), 'Dens')}`)) setInvestments((is) => is.filter((i) => i.id !== inv.id))
          }}
          documents={
            <DocumentsPanel
              parentId={inv.id} owner={inv.company} what="investeringen" example="selskabets ESG-rapport"
              documents={documents} confirm={confirm}
            />
          }
          documentCount={documents.count(inv.id)}
        />
    )
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      {dialog}
      <div className="section-head">
        <h2 id={`${id}-heading`}>Kategori 15 — investeringer</h2>
        {tab === 'investeringer' && (
          <button type="button" onClick={() => setInvestments((is) => [...is, blank(defaultDate)])}>Ny investering</button>
        )}
      </div>

      <nav aria-label="Kategori 15" className="subnav">
        <ul>
          {cat15Tabs.map((t) => (
            <li key={t.id}>
              <a href={cat15Href(t.id)} aria-current={t.id === tab ? 'page' : undefined}>
                {t.label}{t.id === 'import' && batches.length > 0 ? ` (${batches.length})` : ''}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {tab === 'import' && (
        <>
          <InvestmentsImport investments={investments} setInvestments={setInvestments} open />
          <ImportedList
            investments={investments}
            onDelete={async (batch) => {
              const n = batch.ids.length
              const what = `${formatNumber(n, 0)} ${n === 1 ? 'investering' : 'investeringer'} fra importen ${batch.periodLabel}`
              const ids = new Set(batch.ids)
              if (!(await confirm(`Slet ${what}? Det gælder også investeringer, importen opdaterede, og eventuelle ændringer du har lavet i dem.${andDocuments(ids, 'Deres')} Det kan ikke fortrydes.`, 'Slet import'))) return
              setInvestments((is) => is.filter((i) => !ids.has(i.id)))
            }}
          />
          <p className="muted">
            Importen opretter og opdaterer investeringer på fanen{' '}
            <a href={cat15Href('investeringer')}>Investeringer</a>, hvor beløb, faktor og ejerandel rettes.
          </p>
        </>
      )}

      {tab === 'investeringer' && (
      <>
      <BulkFactor
        count={investments.filter(withoutFactor).length}
        options={options}
        onApply={(factorId) => setInvestments((is) => is.map((i) => (withoutFactor(i) ? { ...i, factorId } : i)))}
      />
      <p className="muted">
        Den forholdsmæssige andel af investeringernes udledninger. Kun ejerandele på højst 50 % tæller med;
        større ejerandele er konsolideret i Scope 1 og 2. Har selskabet et klimaregnskab, bruges dets
        udledning i kg CO2e × ejerandel. Ellers skønnes udledningen som investeringsbeløbet i EUR × en
        branchefaktor pr. EUR, som datamanualen foreskriver — eller, som i den oprindelige app, omsætning i
        EUR × faktor × ejerandel. Beløb i DKK omregnes til EUR med ECB's referencekurs på investeringens
        dato. Tallene er årstal: hver investering dækker de 12 måneder til og med dens
        dato — 31. juli for regnskabsåret august–juli, 31. december for et kalenderår — og tæller med for
        den del, der ligger i perioden. Er selskabet købt eller solgt i løbet af de 12 måneder, angives
        datoen, så kun dagene med ejerskab tæller.
      </p>

      {cat15.duplicates.length > 0 && (
        <p className="warning">
          <strong>Samme selskab flere gange for de samme måneder:</strong>{' '}
          {cat15.duplicates.map((d) => `${d.company} (${d.covers})`).join(', ')}. Hver linje tæller med, så
          de måneder, der overlapper, tælles dobbelt.
        </p>
      )}
      {cat15.decidedCount > 0 && (
        <p className={cat15.completeCount === cat15.decidedCount ? 'muted' : 'warning'} role="status">
          {cat15.completeCount === cat15.decidedCount
            ? `Alle ${formatNumber(cat15.decidedCount, 0)} investeringer er markeret færdige.`
            : `${formatNumber(cat15.completeCount, 0)} af ${formatNumber(cat15.decidedCount, 0)} investeringer er markeret færdige; ${formatNumber(cat15.decidedCount - cat15.completeCount, 0)} er ikke færdige.`}
          {cat15.excludedCount > 0 && ` ${formatNumber(cat15.excludedCount, 0)} ${cat15.excludedCount === 1 ? 'medtages' : 'medtages'} ikke.`}
        </p>
      )}
      {cat15.pendingCount > 0 && (
        <p className="warning">
          {cat15.pendingCount === 1 ? '1 investering mangler' : `${cat15.pendingCount} investeringer mangler`} data
          og tæller ikke med endnu.
        </p>
      )}

      <LargestEmitters cat15={cat15} />

      {investments.length > 1 && (
        <div className="location-settings investment-filter" role="search" aria-label="Find investering">
          <div className="field wide">
            <label htmlFor={`${id}-q`}>Søg investering</label>
            <input id={`${id}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby={`${id}-shown`} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-sort`}>Sortér</label>
            <select id={`${id}-sort`} value={sort} onChange={(e) => setSort(e.target.value as InvestmentSort)}>
              <option value="list">Som importeret</option>
              <option value="largest">Størst udledning først</option>
              <option value="smallest">Mindst udledning først</option>
              <option value="name">Navn A–Å</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-group`}>Gruppér</label>
            <select id={`${id}-group`} value={grouped ? 'stage' : 'none'} onChange={(e) => setGrouped(e.target.value === 'stage')}>
              <option value="stage">Efter hvor langt de er</option>
              <option value="none">Ingen</option>
            </select>
          </div>
          <p id={`${id}-shown`} className="muted" role="status">
            {shown.length === investments.length ? `${formatNumber(shown.length, 0)} investeringer.` : `${formatNumber(shown.length, 0)} af ${formatNumber(investments.length, 0)} investeringer passer på søgningen.`}
          </p>
        </div>
      )}

      {investments.length === 0 && (
        <div className="empty">
          <p>Ingen investeringer.</p>
        </div>
      )}

      {byStage
        ? groups.map((g) => (
          <section key={g.stage.id} aria-labelledby={`${id}-${g.stage.id}`}>
            <h3 id={`${id}-${g.stage.id}`}>{g.stage.label} ({formatNumber(g.results.length, 0)})</h3>
            <p className="muted">{g.stage.note}</p>
            {g.results.map(card)}
          </section>
        ))
        : shown.map(card)}

      {cat15.rows.length > 0 && (
        <p className="strong">
          Kategori 15 i alt: {formatNumber(cat15.total, 3)} tCO2e
          {cat15.consolidatedCount > 0 && (
            <span className="muted"> · {cat15.consolidatedCount === 1 ? '1 ejerandel' : `${cat15.consolidatedCount} ejerandele`} over 50 % er udeladt (konsolideret)</span>
          )}
        </p>
      )}
      </>
      )}
    </section>
  )
}

/**
 * One factor for every holding on revenue that has none: an import brings in dozens at once, and
 * most get the same EXIOBASE sector. Each can be changed on its own afterwards.
 */
function BulkFactor({ count, options, onApply }: { count: number; options: readonly Factor[]; onApply: (factorId: string) => void }) {
  const id = useId()
  const [factorId, setFactorId] = useState('')
  if (count === 0 || !options.some(fitsInvestment)) return null
  return (
    <div className="bulk-factor">
      <FactorSearchSelect id={`${id}-factor`} label="Faktor til investeringer uden faktor" factors={options} fits={fitsInvestment} misfit="Ikke pr. EUR" value={factorId} emptyLabel="Vælg faktor …" onChange={setFactorId} />
      <button type="button" disabled={!factorId} onClick={() => { onApply(factorId); setFactorId('') }}>
        Brug på {formatNumber(count, 0)} {count === 1 ? 'investering' : 'investeringer'}
      </button>
    </div>
  )
}

function InvestmentCard({ result, lastYear, options, counted, onChange, onDelete, documents, documentCount }: {
  result: InvestmentResult
  /** The same company's holding the year before, and what it came to */
  lastYear: PreviousYear | null
  options: readonly Factor[]
  counted: boolean
  onChange: (patch: Partial<Investment>) => void
  onDelete: () => void
  /** The holding's documentation, shown below its figures */
  documents: ReactNode
  documentCount: number
}) {
  const id = useId()
  const inv = result.investment
  const trimmed = result.owned && result.covers && (result.owned.start !== result.covers.start || result.owned.end !== result.covers.end)
  const status = result.excluded
    ? `Medtages ikke${inv.excludedReason?.trim() ? `: ${inv.excludedReason.trim()}` : ' — angiv en begrundelse'}`
    : result.covers && !result.owned
    ? 'Ejet fra/til passer ikke med de 12 måneder — tæller ikke med'
    : !counted
      ? `${trimmed ? `Ejet ${ownedLabel(result.owned!)}` : coverLabel(result.covers)} ligger uden for perioden — tæller ikke med`
    : inv.ownershipPct === null
      ? 'Angiv ejerandel'
      : !result.included
        ? '> 50 % — konsolideret i Scope 1 og 2, tæller ikke med her'
        : result.pending
          ? `${result.missing ?? 'Mangler data'} — tæller ikke med`
          : null
  // A holding that counts, or is left out on purpose, can be marked complete once nothing is missing.
  const decided = result.excluded || (counted && result.included)
  const canComplete = decided && (result.excluded || !result.pending)

  // Folded to one line, so an import of a hundred holdings stays readable. A new, empty one
  // opens, since it has to be filled in.
  const [open, setOpen] = useState(inv.company === '')

  return (
    <details className="card investment-details" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="investment-name">{inv.company || 'Ny investering'}</span>
        <span className="muted">
          {inv.organizationId && ` · ${inv.organizationId}`}
          {' '}· {coverLabel(result.covers)}
          {inv.ownedFrom && ` · købt ${formatDate(inv.ownedFrom)}`}
          {inv.ownedTo && ` · solgt ${formatDate(inv.ownedTo)}`}
          {' '}· {inv.ownershipPct === null ? 'ejerandel mangler' : `${formatNumber(inv.ownershipPct, 2)} %`}
          {documentCount > 0 && ` · ${documentCount} ${documentCount === 1 ? 'dokument' : 'dokumenter'}`}
        </span>
        {status && <span className={result.excluded ? 'muted' : 'pending'}> · {status}</span>}
        {decided && (inv.complete && canComplete
          ? <span className="investment-status done"> · Færdig</span>
          : <span className="investment-status"> · Ikke færdig</span>)}
        {lastYear && <LastYear lastYear={lastYear} />}
        {!status && result.kgCO2e > 0 && <strong className="investment-value">{formatNumber(result.kgCO2e / 1000, 3)} tCO2e</strong>}
      </summary>
      <fieldset className="conditions investment-decision">
        <legend>Medtagelse og status</legend>
        <label className="check">
          <input type="checkbox" checked={inv.excluded === true} onChange={(e) => onChange(e.target.checked ? { excluded: true, excludedReason: inv.excludedReason ?? '' } : { excluded: undefined, excludedReason: undefined })} />
          Medtages ikke
        </label>
        {inv.excluded && (
          <div className="field wide">
            <label htmlFor={`${id}-reason`}>Begrundelse</label>
            <input
              id={`${id}-reason`} value={inv.excludedReason ?? ''} onChange={(e) => onChange({ excludedReason: e.target.value })}
              aria-invalid={!inv.excludedReason?.trim()} aria-describedby={!inv.excludedReason?.trim() ? `${id}-reason-err` : undefined}
            />
            {!inv.excludedReason?.trim() && <p id={`${id}-reason-err`} className="error">Angiv, hvorfor investeringen ikke medtages.</p>}
          </div>
        )}
        <label className="check">
          <input
            type="checkbox" checked={inv.complete === true && canComplete} disabled={!canComplete}
            aria-describedby={!canComplete ? `${id}-complete-hint` : undefined}
            onChange={(e) => onChange({ complete: e.target.checked || undefined })}
          />
          Beregningen er færdig
        </label>
        {!canComplete && (
          <p id={`${id}-complete-hint`} className="muted">
            {decided ? 'Kan markeres færdig, når der ikke mangler data.' : 'Kan markeres færdig, når investeringen tæller med eller er markeret Medtages ikke.'}
          </p>
        )}
        {inv.complete && decided && !canComplete && <p className="warning-text">Var markeret færdig, men mangler nu data.</p>}
      </fieldset>
      <div className="location-settings">
        <div className="field">
          <label id={`${id}-name-label`} htmlFor={`${id}-name`}>Selskab</label>
          <input id={`${id}-name`} value={inv.company} onChange={(e) => onChange({ company: e.target.value })} />
          {(inv.organizationId || inv.businessArea) && (
            <p className="muted">
              {[inv.organizationId && `OrganizationID ${inv.organizationId}`, inv.businessArea && `Forretningsområde: ${inv.businessArea}`].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor={`${id}-date`}>Opgjort til og med<span className="optional"> (dækker 12 mdr.)</span></label>
          <input id={`${id}-date`} type="date" value={inv.date} onChange={(e) => onChange({ date: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-from`}>Ejet fra<span className="optional"> (hvis købt i de 12 mdr.)</span></label>
          <input
            id={`${id}-from`} type="date" value={inv.ownedFrom ?? ''} min={result.covers?.start} max={result.covers?.end}
            onChange={(e) => onChange({ ownedFrom: e.target.value || undefined })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-to`}>Ejet til<span className="optional"> (hvis solgt i de 12 mdr.)</span></label>
          <input
            id={`${id}-to`} type="date" value={inv.ownedTo ?? ''} min={result.covers?.start} max={result.covers?.end}
            onChange={(e) => onChange({ ownedTo: e.target.value || undefined })}
          />
        </div>
        <NumberField label="Ejerandel (%)" value={inv.ownershipPct} onCommit={(v) => onChange({ ownershipPct: v })} />
        <div className="field">
          <label htmlFor={`${id}-acc`}>Regnskabsmetode</label>
          <select id={`${id}-acc`} value={inv.accountingMethod} onChange={(e) => onChange({ accountingMethod: e.target.value as Investment['accountingMethod'] })}>
            <option value="Ass.">Ass. (associeret)</option>
            <option value="Other investments">Other investments</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-basis`}>Datagrundlag</label>
          <select id={`${id}-basis`} value={inv.basis} onChange={(e) => onChange({ basis: e.target.value as InvestmentBasis })}>
            <option value="CO2e">Rapporteret CO2e</option>
            <option value="Revenue">Omsætning × faktor</option>
            <option value="Investment">Investeringsbeløb × faktor</option>
          </select>
        </div>
        <div className="field end">
          <button type="button" className="link" onClick={onDelete}>
            Slet investering<span className="visually-hidden">: {inv.company}</span>
          </button>
        </div>
      </div>

      <div className="location-settings">
        {inv.basis === 'CO2e' && (
          <NumberField label="Selskabets udledning (kg CO2e)" value={inv.totalKgCO2e} onCommit={(v) => onChange({ totalKgCO2e: v })} />
        )}
        {inv.basis === 'Revenue' && (
          <>
            <NumberField label="Omsætning (DKK)" hint="eller angiv beløb og kurs" value={inv.revenueDKK} onCommit={(v) => onChange({ revenueDKK: v })} />
            <NumberField label="Omsætning i lokal valuta" value={inv.revenueLocal} onCommit={(v) => onChange({ revenueLocal: v })} />
            <div className="field">
              <label htmlFor={`${id}-cur`}>Valuta</label>
              <select id={`${id}-cur`} value={inv.localCurrency} onChange={(e) => onChange({ localCurrency: e.target.value })}>
                {localCurrencies(inv.localCurrency).map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </div>
            <NumberField label="Kurs (DKK pr. enhed)" hint="tom: ECB-kursen på datoen" value={inv.rateLocalToDKK} onCommit={(v) => onChange({ rateLocalToDKK: v })} />
          </>
        )}
        {inv.basis === 'Investment' && (
          <NumberField label="Investeringsbeløb (DKK)" value={inv.investmentDKK} onCommit={(v) => onChange({ investmentDKK: v })} />
        )}
        {inv.basis !== 'CO2e' && (
          <>
            <FactorSearchSelect
              id={`${id}-factor`} label="Faktor" factors={options} fits={fitsInvestment} misfit="Ikke pr. EUR" value={inv.factorId ?? ''} emptyLabel="Egen faktor" allowEmpty
              keptLabel={factorLabel(result.factor)} onChange={(v) => onChange({ factorId: v || null })}
            />
            {inv.factorId ? (
              <p className="field">
                {result.factorKgPerEUR === null
                  ? <span className="pending">Faktorens værdi mangler — angiv den på Faktorer-siden</span>
                  : result.deflation.status === 'applied' && result.regulatedKgPerEUR !== null
                    ? <>{formatFactor(result.regulatedKgPerEUR)} kg CO2e pr. EUR <span className="sub"><a href="#/faktorer/indeksregulering">Indeksreguleret</a> til {result.deflation.year}</span></>
                    : <>{formatFactor(result.factorKgPerEUR)} kg CO2e pr. EUR</>}
                {result.factor && <span className="sub">{result.factor.source}</span>}
              </p>
            ) : (
              <>
                <NumberField label="Egen faktor (kg CO2e pr. EUR)" value={inv.factorKgPerEUR} onCommit={(v) => onChange({ factorKgPerEUR: v })} />
                <div className="field">
                  <label htmlFor={`${id}-fsrc`}>Faktorkilde</label>
                  <input id={`${id}-fsrc`} value={inv.factorSource} onChange={(e) => onChange({ factorSource: e.target.value })} />
                </div>
              </>
            )}
          </>
        )}
        <div className="field">
          <label htmlFor={`${id}-src`}>Datakilde</label>
          <input id={`${id}-src`} value={inv.dataSource} onChange={(e) => onChange({ dataSource: e.target.value })} />
        </div>
      </div>

      <p className={status ? 'warning' : 'muted'}>
        {inv.basis === 'Revenue' && result.revenueEUR !== null && <>Omsætning {formatNumber(result.revenueEUR, 0)} EUR · </>}
        {inv.basis === 'Investment' && result.investmentEUR !== null && <>Investeret {formatNumber(result.investmentEUR, 0)} EUR · </>}
        {result.localRate && (inv.localCurrency || 'DKK') !== 'DKK' && <>{localRateLabel(result.localRate, inv.localCurrency, inv.date)} · </>}
        {inv.basis !== 'CO2e' && <>{rateLabel(result.eurRate, inv.date)} · </>}
        {(deflationWarning(result.deflation) ?? deflationNote(result.deflation)) && <>{deflationWarning(result.deflation) ?? deflationNote(result.deflation)} · </>}
        Ejerandel {formatNumber(result.share * 100, 1)} % · hele {coverLabel(result.covers)}: {formatNumber(result.annualKgCO2e / 1000, 3)} tCO2e
        {trimmed && <> · ejet {ownedLabel(result.owned!)}</>}
        {' '}· {formatNumber(result.shareInPeriod * 100, 1)} % af de 12 måneder {trimmed ? 'ejet og ' : ''}i perioden: <strong>{formatNumber(result.kgCO2e / 1000, 3)} tCO2e</strong>
        {status && <> — <strong>{status}</strong></>}
      </p>
      {documents}
    </details>
  )
}

/** The DKK→EUR rate used, and where it's from, so the holding documents its own conversion. */
function rateLabel({ value, rateDate }: DkkRate, date: string): string {
  if (value === null) return 'Ingen kurs til EUR'
  const rate = `Kurs ${formatNumber(value, 4)} DKK pr. EUR`
  return rateDate
    ? `${rate} (ECB-referencekurs ${formatDate(rateDate)})`
    : `${rate} (fast kurs; ingen ECB-kurs ${formatDate(date)})`
}

/** The rate the local revenue was converted with: the one entered, or the ECB rate it fell back to. */
function localRateLabel({ value, rateDate, note }: DkkRate, code: string, date: string): string {
  if (value === null) return `Ingen ECB-kurs for ${code} ${formatDate(date)} — angiv kursen`
  const rate = `Kurs ${formatNumber(value, 4)} DKK pr. ${code}`
  if (rateDate) return `${rate} (ECB-referencekurs ${formatDate(rateDate)})`
  return note ? `${rate} (fast kurs; ingen ECB-kurs ${formatDate(date)})` : `${rate} (angivet)`
}

/** The currencies to choose from: the fixed ones and those with ECB rates, plus the holding's own. */
function localCurrencies(current: string): string[] {
  const codes = [...currencyRates.map((c) => c.code), ...dailyRates.codes]
  if (current) codes.push(current)
  return [...new Set(codes)]
}

const ownedLabel = (owned: Period) => `${formatDate(owned.start)}–${formatDate(owned.end)}`

/** Each import's holdings, with a button that deletes them all */
function ImportedList({ investments, onDelete }: { investments: readonly Investment[]; onDelete: (batch: ImportedBatch) => void }) {
  const id = useId()
  const batches = importedBatches(investments)
  if (batches.length === 0) return null
  return (
    <section aria-labelledby={`${id}-heading`} className="imported-list">
      <h3 id={`${id}-heading`}>Importerede data</h3>
      <ul className="plain">
        {batches.map((b) => (
          <li key={b.source}>
            <strong>{b.periodLabel}</strong> fra koncernsystemet · {formatNumber(b.ids.length, 0)} {b.ids.length === 1 ? 'investering' : 'investeringer'}{' '}
            <button type="button" className="link" onClick={() => onDelete(b)}>
              Slet<span className="visually-hidden"> importen {b.periodLabel}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** What the same company's holding came to the year before: short on the line, the details on hover. */
function LastYear({ lastYear: { holding, result } }: { lastYear: PreviousYear }) {
  const value = result.excluded ? 'medtaget ikke' : result.pending ? 'manglede data' : !result.included ? 'konsolideret' : `${formatNumber(result.kgCO2e / 1000, 3)} t`
  const factor = result.factor ? factorLabel(result.factor) : result.factorKgPerEUR !== null ? 'egen faktor' : null
  const details = [
    `Sidste år (${coverLabel(result.covers)}): ${value}`,
    holding.ownershipPct !== null && `ejerandel ${formatNumber(holding.ownershipPct, 2)} %`,
    factor && result.factorKgPerEUR !== null && `faktor ${factor}, ${formatFactor(result.factorKgPerEUR)} kg CO2e/EUR`,
  ].filter(Boolean).join(' · ')
  return <span className="muted last-year" title={details}> · Sidste år: {value}<span className="visually-hidden"> ({details})</span></span>
}

/** The holdings that emit most in the period, with each one's share of category 15 */
function LargestEmitters({ cat15 }: { cat15: Category15 }) {
  const top = largestEmitters(cat15.rows.filter((r) => r.included && !r.excluded && !r.pending), 10)
  if (top.length < 2) return null
  const totalKg = cat15.total * 1000
  const max = top[0].kgCO2e
  return (
    <div className="card largest-emitters">
      <h3>Største udledere</h3>
      <div className="table-wrap">
        <table className="drill-bars">
          <caption className="visually-hidden">De {top.length} investeringer med størst udledning i perioden</caption>
          <thead>
            <tr><th scope="col">Investering</th><td aria-hidden="true" /><th scope="col" className="num">tCO2e</th><th scope="col" className="num">Andel</th></tr>
          </thead>
          <tbody>
            {top.map((r) => (
              <tr key={r.investment.id}>
                <th scope="row">{r.investment.company}<span className="sub">{coverLabel(r.covers)}</span></th>
                <td className="bar-cell" aria-hidden="true"><span className="bar" style={{ width: `${(r.kgCO2e / max) * 100}%` }} /></td>
                <td className="num">{formatNumber(r.kgCO2e / 1000, 3)}</td>
                <td className="num">{totalKg > 0 ? `${formatNumber((r.kgCO2e / totalKg) * 100, 1)} %` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
