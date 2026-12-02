import { useId, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import type { Factor } from '../data/factors'
import type { Period } from '../calc/dates'
import { surveyResult, type Category7, type CommutingModeId, type ModeAnswers, type Survey, type SurveyResult } from '../calc/commuting'
import { formatDate, formatFactor, formatNumber } from '../format'
import { factorLabel } from '../factors/label'
import { newId } from '../newId'
import { NumberField } from '../ui'
import { useConfirm } from '../confirm'
import { DocumentsPanel } from '../documents/DocumentsPanel'
import { useDocumentList } from '../storage/documents'

type Props = {
  cat7: Category7
  surveys: Survey[]
  setSurveys: Dispatch<SetStateAction<Survey[]>>
  factors: readonly Factor[]
  period: Period
}

export function CommutingSection({ cat7, surveys, setSurveys, factors, period }: Props) {
  const defaultDate = period.start
  const id = useId()
  const update = (surveyId: string, patch: Partial<Survey>) =>
    setSurveys((ss) => ss.map((s) => (s.id === surveyId ? { ...s, ...patch } : s)))
  const updateMode = (surveyId: string, modeId: CommutingModeId, patch: Partial<ModeAnswers>) =>
    setSurveys((ss) =>
      ss.map((s) => {
        if (s.id !== surveyId) return s
        const current = s.modes[modeId] ?? { respondents: null, distanceKm: null, officeDaysPerWeek: null }
        return { ...s, modes: { ...s.modes, [modeId]: { ...current, ...patch } } }
      }),
    )
  const counted = new Set(cat7.surveys.map((r) => r.survey.id))
  const { confirm, dialog } = useConfirm()
  const documents = useDocumentList('survey')

  return (
    <section aria-labelledby={`${id}-heading`}>
      {dialog}
      <div className="section-head">
        <h2 id={`${id}-heading`}>Kategori 7 — medarbejderpendling</h2>
        <button type="button" onClick={() => setSurveys((ss) => [...ss, { id: newId(), label: 'Pendlingsundersøgelse', date: defaultDate, employees: null, responses: null, workWeeksPerYear: 46, modes: {} }])}>
          Ny undersøgelse
        </button>
      </div>
      <p className="muted">
        Opgøres ud fra en pendlingsundersøgelse, der skaleres op til hele medarbejderstaben: for
        hvert transportmiddel er km pr. år = afstand én vej × 2 × kontordage pr. uge × arbejdsuger
        × andel af besvarelserne × antal medarbejdere. Afstand og kontordage er gennemsnit pr. person
        blandt dem, der har svaret for transportmidlet, ikke summen af besvarelserne. Hver
        undersøgelse gælder for det kalenderår,
        den er dateret i, og tæller med for den del af året, der ligger i perioden. Et regnskabsår fra
        juli til juni bruger altså halvdelen af hvert års undersøgelse.
      </p>

      {cat7.duplicateYears.length > 0 && (
        <p className="warning">
          <strong>Flere undersøgelser for samme år ({cat7.duplicateYears.join(', ')}).</strong> Hver
          tæller med for hele året, så pendlingen tælles dobbelt. Behold én undersøgelse pr. år.
        </p>
      )}
      {surveys.length > 0 && cat7.yearsWithoutSurvey.length > 0 && (
        <p className="warning">
          <strong>Ingen undersøgelse for {cat7.yearsWithoutSurvey.join(', ')}.</strong> Pendlingen i
          den del af perioden tæller ikke med. Tilføj en undersøgelse dateret i det år.
        </p>
      )}

      {surveys.length === 0 && (
        <div className="empty">
          <p>Ingen pendlingsundersøgelser.</p>
        </div>
      )}

      {surveys.map((s) => (
        <SurveyCard
          key={s.id}
          result={surveyResult(s, factors, period)}
          counted={counted.has(s.id)}
          factors={factors}
          onChange={(patch) => update(s.id, patch)}
          onModeChange={(modeId, patch) => updateMode(s.id, modeId, patch)}
          onDelete={async () => {
            const n = documents.count(s.id)
            const andDocuments = n === 0 ? '' : n === 1 ? ' Dens dokument slettes også.' : ` Dens ${n} dokumenter slettes også.`
            if (await confirm(`Slet ${s.label}?${andDocuments}`)) setSurveys((ss) => ss.filter((x) => x.id !== s.id))
          }}
          documents={documents.store && (
            <DocumentsPanel parentId={s.id} owner={s.label} what="undersøgelsen" example="svarene fra undersøgelsen" documents={documents} confirm={confirm} />
          )}
        />
      ))}
    </section>
  )
}

function SurveyCard({ result, counted, factors, onChange, onModeChange, onDelete, documents }: {
  result: SurveyResult
  counted: boolean
  factors: readonly Factor[]
  onChange: (patch: Partial<Survey>) => void
  onModeChange: (modeId: CommutingModeId, patch: Partial<ModeAnswers>) => void
  onDelete: () => void
  /** The survey's documentation (ADR 0035), where documents can be kept */
  documents: ReactNode
}) {
  const id = useId()
  const { survey } = result
  const pendingModes = result.modes.filter((m) => m.pending)
  // Which span the answers are being counted for, and where it came from. A survey saved before
  // the span was recorded has none, and still stands for the calendar year of its date.
  const recorded = Boolean(survey.coversFrom && survey.coversTo)
  const coversNote = result.covers
    ? recorded
      ? `Svarene dækker ${formatDate(result.covers.start)}–${formatDate(result.covers.end)}.`
      : `Dækker fra og til er ikke udfyldt, så svarene regnes for hele ${result.year} — angiv tidsrummet, hvis undersøgelsen dækker noget andet.`
    : null
  return (
    <article className="card" aria-labelledby={`${id}-label`}>
      <div className="location-settings">
        <div className="field">
          <label id={`${id}-label`} htmlFor={`${id}-name`}>Undersøgelse</label>
          <input id={`${id}-name`} value={survey.label} onChange={(e) => onChange({ label: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-date`}>Dato <span className="optional">(hvornår den blev gennemført)</span></label>
          <input id={`${id}-date`} type="date" value={survey.date} onChange={(e) => onChange({ date: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-covers-from`}>Dækker fra</label>
          <input id={`${id}-covers-from`} type="date" value={survey.coversFrom ?? ''} onChange={(e) => onChange({ coversFrom: e.target.value || null })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-covers-to`}>Dækker til</label>
          <input id={`${id}-covers-to`} type="date" value={survey.coversTo ?? ''} onChange={(e) => onChange({ coversTo: e.target.value || null })} />
        </div>
        <NumberField label="Antal medarbejdere" value={survey.employees} onCommit={(v) => onChange({ employees: v })} />
        <NumberField
          label="Besvarelser"
          hint={result.responseRate === null ? undefined : `svarprocent ${formatNumber(result.responseRate, 0)} %`}
          value={survey.responses}
          onCommit={(v) => onChange({ responses: v })}
        />
        <NumberField label="Arbejdsuger pr. år" value={survey.workWeeksPerYear} onCommit={(v) => onChange({ workWeeksPerYear: v })} />
        <div className="field end">
          <button type="button" className="link" onClick={onDelete}>
            Slet undersøgelse<span className="visually-hidden">: {survey.label}</span>
          </button>
        </div>
      </div>
      {coversNote && <p className="muted">{coversNote}</p>}
      {!counted && (
        <p className="warning">
          Undersøgelsen dækker {result.covers ? `${formatDate(result.covers.start)}–${formatDate(result.covers.end)}` : 'et ukendt tidsrum'}, som ligger uden for perioden, så den
          tæller ikke med. Tallene herunder viser kun hele året.
        </p>
      )}
      {result.unansweredRespondents > 0 && (
        <p className="warning">
          {formatNumber(result.unansweredRespondents, 0)} af {formatNumber(result.totalRespondents, 0)} besvarelser
          ({formatNumber(result.unansweredShare * 100, 0)} %) hører til et transportmiddel uden afstand eller
          kontordage, så de giver 0 km og mangler i totalen:{' '}
          {result.modes.filter((m) => m.unanswered).map((m) => m.mode.label).join(', ')}.
        </p>
      )}
      {!survey.employees && <p className="warning">Angiv antal medarbejdere — ellers kan besvarelserne ikke skaleres op.</p>}

      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Transportmidler i {survey.label}</caption>
          <thead>
            <tr>
              <th scope="col">Transportmiddel</th>
              <th scope="col">Besvarelser</th>
              <th scope="col">Afstand én vej (km)<span className="sub">gennemsnit pr. person</span></th>
              <th scope="col">Kontordage pr. uge<span className="sub">gennemsnit pr. person</span></th>
              <th scope="col" className="num">Andel</th>
              <th scope="col" className="num">km pr. år</th>
              <th scope="col" className="num">Faktor</th>
              <th scope="col" className="num">tCO2e i perioden</th>
            </tr>
          </thead>
          <tbody>
            {result.modes.map((m) => {
              const a = m.answers
              const alternatives = 'alternatives' in m.mode ? m.mode.alternatives : []
              return (
                <tr key={m.mode.id}>
                  <th scope="row">{m.mode.label}</th>
                  <td><NumberField label={`Besvarelser, ${m.mode.label}`} hideLabel value={a?.respondents ?? null} onCommit={(v) => onModeChange(m.mode.id, { respondents: v })} /></td>
                  <td><NumberField label={`Afstand én vej i gennemsnit pr. person, ${m.mode.label}`} hideLabel value={a?.distanceKm ?? null} onCommit={(v) => onModeChange(m.mode.id, { distanceKm: v })} /></td>
                  <td>
                    <NumberField label={`Kontordage pr. uge i gennemsnit pr. person, ${m.mode.label}`} hideLabel value={a?.officeDaysPerWeek ?? null} onCommit={(v) => onModeChange(m.mode.id, { officeDaysPerWeek: v })} />
                    {m.warning && <span className="sub warning-text">{m.warning}</span>}
                  </td>
                  <td className="num">{formatNumber(m.share * 100, 0)} %</td>
                  <td className="num">{formatNumber(m.kmPerYear, 0)}</td>
                  <td className="num">
                    {alternatives.length > 0 ? (
                      <>
                        <label className="visually-hidden" htmlFor={`${id}-${m.mode.id}-factor`}>Faktor for {m.mode.label}</label>
                        <select id={`${id}-${m.mode.id}-factor`} value={a?.factorId ?? m.mode.factorId} onChange={(e) => onModeChange(m.mode.id, { factorId: e.target.value === m.mode.factorId ? null : e.target.value })}>
                          {[m.mode.factorId, ...alternatives].map((fid) => {
                            const f = factors.find((x) => x.id === fid)
                            return <option key={fid} value={fid}>{f ? `${f.name}: ${formatFactor(f.value ?? 0)}` : fid}</option>
                          })}
                        </select>
                      </>
                    ) : m.mode.id === 'k7-andet' ? (
                      <NumberField label="Egen faktor for andet transportmiddel (kg CO2e/km)" hideLabel placeholder="Faktor mangler" value={a?.customFactor ?? null} onCommit={(v) => onModeChange(m.mode.id, { customFactor: v })} />
                    ) : (
                      <>
                        {m.factorValue === null ? <span className="pending">Faktor mangler</span> : formatFactor(m.factorValue)}
                        {m.factor && <span className="sub">{factorLabel(m.factor)}</span>}
                      </>
                    )}
                  </td>
                  <td className="num strong">{m.pending ? <span className="pending">Afventer</span> : formatNumber(m.tCO2e, 3)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">I alt</th>
              <td className="num strong">{formatNumber(result.totalRespondents, 0)}</td>
              <td colSpan={5} className="muted">
                Hele {result.year ?? 'året'}: {formatNumber(result.annualT, 3)} tCO2e · perioden dækker {formatNumber(result.yearShare * 100, 1)} % af året
              </td>
              <td className="num strong">{formatNumber(result.total, 3)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {pendingModes.length > 0 && (
        <p className="warning">
          {pendingModes.map((m) => m.mode.label).join(', ')} mangler en faktor og tæller ikke med endnu.
        </p>
      )}
      {documents}
    </article>
  )
}
