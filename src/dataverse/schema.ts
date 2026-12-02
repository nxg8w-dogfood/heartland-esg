// The Dataverse tables for the climate accounts (docs/adr/0005, 0006 and 0007), as data. The
// apply script (scripts/dataverse-apply.ts) creates whatever is missing in an environment, so
// this file is the source of truth for the schema and is reviewed like any other code.
//
// Names are Danish without æ/ø/å, prefixed with the publisher prefix `hlesg`. Record ids are
// the app's own UUIDs, used unchanged as primary keys, so no table has an extra id column.

import type { AccountData } from '../storage/account'

/** The largest document, in KB: 128 MB, the most Dataverse takes in a single upload request (docs/adr/0042). */
export const FILE_MAX_KB = 131_072

export const PUBLISHER = {
  uniqueName: 'heartland',
  friendlyName: 'Heartland',
  prefix: 'hlesg',
  /** Choice values are this × 10,000 + n, as Dataverse requires for a publisher's choices */
  optionValuePrefix: 74810,
} as const

export const SOLUTION = { uniqueName: 'HeartlandESG', friendlyName: 'Heartland ESG', version: '1.0.0.0' } as const

export type Choice = { value: number; label: string; appValue: string }

export type Column =
  | { kind: 'text'; name: string; label: string; maxLength: number; required?: boolean; description?: string }
  | { kind: 'memo'; name: string; label: string; maxLength: number; description?: string }
  | { kind: 'decimal'; name: string; label: string; precision: number; min: number; max: number; description?: string }
  | { kind: 'integer'; name: string; label: string; min: number; max: number; description?: string }
  | { kind: 'date'; name: string; label: string; required?: boolean; description?: string }
  | { kind: 'datetime'; name: string; label: string; description?: string }
  | { kind: 'boolean'; name: string; label: string; trueLabel: string; falseLabel: string; default: boolean; description?: string }
  | { kind: 'choice'; name: string; label: string; options: readonly Choice[]; required?: boolean; description?: string }
  | { kind: 'lookup'; name: string; label: string; target: string; required: boolean; onDelete: 'Cascade' | 'RemoveLink' | 'Restrict'; description?: string }
  /** Binary data, up to maxSizeKB. Uploaded and downloaded on its own, never with the record. */
  | { kind: 'file'; name: string; label: string; maxSizeKB: number; description?: string }

export type Table = {
  /** Logical name, lowercase, e.g. hlesg_linje */
  name: string
  label: string
  pluralLabel: string
  description: string
  /** The primary name column */
  primary: { name: string; label: string; maxLength: number; required: boolean }
  columns: readonly Column[]
  /**
   * Read and written on its own, as the user adds or removes something, rather than loaded and
   * saved with the group (documents, ADR 0029). The group store leaves it alone.
   */
  separate?: true
}

const P = PUBLISHER.prefix
const n = (s: string) => `${P}_${s}`
const option = (i: number, label: string, appValue: string): Choice => ({ value: PUBLISHER.optionValuePrefix * 10_000 + i, label, appValue })

/**
 * Every company-owned table points to its company, as its one parental relationship: deleting,
 * assigning or sharing the company does the same to its records (ADR 0006's business units).
 */
const company: Column = { kind: 'lookup', name: n('virksomhedid'), label: 'Virksomhed', target: n('virksomhed'), required: true, onDelete: 'Cascade' }

// Quantities, amounts and factors share one decimal shape: up to 10 decimals (factors have 5,
// derived values more) and Dataverse's full decimal range.
const decimal = (name: string, label: string, description?: string): Column =>
  ({ kind: 'decimal', name: n(name), label, precision: 10, min: -100_000_000_000, max: 100_000_000_000, description })
const text = (name: string, label: string, maxLength = 100, description?: string): Column => ({ kind: 'text', name: n(name), label, maxLength, description })
const date = (name: string, label: string, required = false): Column => ({ kind: 'date', name: n(name), label, required })

export const lineLists = [
  option(1, 'Scope 1', 'scope1Lines'),
  option(2, 'Scope 2', 'scope2Lines'),
  option(3, 'Kategori 1, indkøb', 'cat1Lines'),
  option(4, 'Kategori 4, fragt', 'cat4Lines'),
  option(5, 'Kategori 4, kurér og pakker', 'cat4SpendLines'),
  option(6, 'Kategori 5, affald', 'cat5Lines'),
  option(7, 'Kategori 6, forretningsrejser', 'cat6Lines'),
] as const

export const tables: readonly Table[] = [
  {
    name: n('koncern'),
    label: 'Koncern',
    pluralLabel: 'Koncerner',
    description: 'Koncernen i miljøet. Præcis én række (ADR 0006).',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: true },
    columns: [],
  },
  {
    name: n('virksomhed'),
    label: 'Virksomhed',
    pluralLabel: 'Virksomheder',
    description: 'En virksomhed i koncernen med sit eget klimaregnskab (ADR 0006).',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: true },
    columns: [],
  },
  {
    name: n('ejerandel'),
    label: 'Ejerandel',
    pluralLabel: 'Ejerandele',
    description: 'Koncernens ejerandel i en virksomhed fra et år, indtil næste ændring (ejerandelsmetoden, ADR 0006).',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: false },
    columns: [
      company,
      { kind: 'integer', name: n('fraaar'), label: 'Fra år', min: 1900, max: 2100 },
      { kind: 'decimal', name: n('procent'), label: 'Ejerandel (%)', precision: 4, min: 0, max: 100 },
    ],
  },
  {
    name: n('klimaregnskab'),
    label: 'Klimaregnskab',
    pluralLabel: 'Klimaregnskaber',
    description: 'Indstillinger for en virksomheds klimaregnskab. Én række pr. virksomhed.',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: false },
    columns: [
      company,
      // Replaced by hlesg_regnskabsperiode (ADR 0013). Read only to make a company's first period
      // from them, and never written again. Kept here because the apply script doesn't change
      // or delete columns, and the store reads every column listed.
      date('periodestart', 'Periode fra'),
      date('periodeslut', 'Periode til'),
      decimal('nettab', 'Nettab for el (kategori 3)'),
      decimal('wttratio', 'WTT/direkte-forhold for el (kategori 3)'),
      { kind: 'boolean', name: n('indeksreguler'), label: 'Indeksregulér spendbeløb', trueLabel: 'Ja', falseLabel: 'Nej', default: false },
      text('indeksserie', 'Indeksserie', 100),
    ],
  },
  {
    name: n('regnskabsperiode'),
    label: 'Regnskabsperiode',
    pluralLabel: 'Regnskabsperioder',
    description: 'En af virksomhedens regnskabsperioder, fx 2025 eller 2025/26. Perioderne overlapper ikke, og linjerne filtreres på deres datoer (ADR 0013).',
    primary: { name: n('navn'), label: 'Navn', maxLength: 100, required: true },
    columns: [
      company,
      date('startdato', 'Startdato', true),
      date('slutdato', 'Slutdato', true),
    ],
  },
  {
    name: n('lokation'),
    label: 'Lokation',
    pluralLabel: 'Lokationer',
    description: 'En lokation med elforbrug og fjernvarme (Scope 2).',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: true },
    columns: [
      company,
      text('kommunekode', 'Kommunekode', 3, 'Danmarks Statistiks kommunekode, fx 751 for Aarhus. Afgør elområdet (DK1/DK2) og dermed elfaktoren (ADR 0012).'),
      text('elnetfamilie', 'Elnet (faktorfamilie)', 100),
      {
        kind: 'choice', name: n('markedsinstrument'), label: 'Market-based instrument', required: true,
        options: [option(1, 'PPA', 'ppa'), option(2, 'Oprindelsesgaranti', 'oprindelsesgaranti'), option(3, 'Residualmiks', 'residualmiks')],
      },
      text('fjernvarmefaktor', 'Fjernvarmefaktor (faktor-id)', 100),
      { kind: 'decimal', name: n('varmeandel'), label: 'Andel af bygningens varme (%)', precision: 2, min: 0, max: 100, description: 'Vores andel af fjernvarmen, når bygningens måler også dækker lejere uden egen måler; normalt vores m² af bygningens m². Tom betyder 100 %.' },
    ],
  },
  {
    name: n('koeretoej'),
    label: 'Køretøj',
    pluralLabel: 'Køretøjer',
    description: 'En diesel- eller benzinbil, evt. plugin-hybrid, i virksomhedens bilpark, slået op i Motorregistret via MotorAPI eller indtastet (ADR 0009).',
    primary: { name: n('nummerplade'), label: 'Nummerplade', maxLength: 10, required: true },
    columns: [
      company,
      text('maerke', 'Mærke', 100),
      text('model', 'Model', 100),
      text('variant', 'Variant', 200),
      {
        kind: 'choice', name: n('braendstof'), label: 'Brændstof', required: true,
        options: [option(1, 'Diesel', 'diesel'), option(2, 'Benzin', 'benzin')],
      },
      date('foersteregistrering', 'Første registrering'),
      { kind: 'decimal', name: n('kmperliter'), label: 'Brændstofforbrug (km/l)', precision: 2, min: 0, max: 1000, description: 'Typegodkendelsens tal, for en plugin-hybrid ved kørsel på brændstof; bruges til at omregne km til liter i Scope 1.' },
      { kind: 'boolean', name: n('pluginhybrid'), label: 'Plugin-hybrid', trueLabel: 'Ja', falseLabel: 'Nej', default: false },
      { kind: 'decimal', name: n('elforbrug'), label: 'Elforbrug (Wh/km)', precision: 1, min: 0, max: 10_000, description: 'Plugin-hybrider: typegodkendelsens elforbrug ved kørsel på el. Vises kun; strøm hører ikke til Scope 1.' },
      { kind: 'decimal', name: n('braendstofandel'), label: 'Andel på brændstof (%)', precision: 0, min: 0, max: 100, description: 'Plugin-hybrider: skøn over, hvor stor en del af de kørte km der er på brændstof.' },
      { kind: 'decimal', name: n('co2gperkm'), label: 'CO2 (g/km)', precision: 2, min: 0, max: 10_000 },
      {
        kind: 'choice', name: n('maalenorm'), label: 'Målt efter',
        options: [option(1, 'WLTP', 'WLTP'), option(2, 'NEDC', 'NEDC')],
      },
      { kind: 'decimal', name: n('raekkevidde'), label: 'Rækkevidde (km)', precision: 0, min: 0, max: 100_000, description: 'Indtastet; registret har det ikke for diesel- og benzinbiler.' },
      {
        kind: 'choice', name: n('datakilde'), label: 'Datakilde', required: true,
        options: [option(1, 'Motorregistret (MotorAPI)', 'lookup'), option(2, 'Indtastet', 'manual')],
      },
      { kind: 'datetime', name: n('hentet'), label: 'Slået op' },
    ],
  },
  {
    name: n('linje'),
    label: 'Linje',
    pluralLabel: 'Linjer',
    description: 'En linje med mængde eller beløb: Scope 1, Scope 2 og Scope 3-kategori 1, 4, 5 og 6 (ADR 0005).',
    primary: { name: n('beskrivelse'), label: 'Beskrivelse', maxLength: 400, required: false },
    columns: [
      company,
      { kind: 'choice', name: n('liste'), label: 'Liste', options: lineLists, required: true, description: 'Hvilken del af regnskabet linjen hører til.' },
      text('gruppe', 'Type', 100, 'Linjetypen i appen, fx s1-diesel eller k6-hotel.'),
      date('dato', 'Dato', true),
      date('tildato', 'Til dato'),
      decimal('maengde', 'Mængde', 'I linjetypens enhed. Scope 2: kWh.'),
      decimal('beloeb', 'Beløb', 'Spendlinjer.'),
      text('valuta', 'Valuta', 3),
      text('faktorid', 'Faktor', 100, 'Faktorens id, når linjen bruger en anden end typens.'),
      decimal('egenfaktor', 'Egen faktor', 'kg CO2e pr. enhed; erstatter tabellens faktor.'),
      { kind: 'lookup', name: n('lokationid'), label: 'Lokation', target: n('lokation'), required: false, onDelete: 'Restrict', description: 'Scope 2-linjer.' },
      {
        kind: 'choice', name: n('energiart'), label: 'Energi', description: 'Scope 2-linjer.',
        options: [option(1, 'El', 'electricity'), option(2, 'Fjernvarme', 'heating')],
      },
      { kind: 'lookup', name: n('koeretoejid'), label: 'Bil', target: n('koeretoej'), required: false, onDelete: 'Restrict', description: 'Scope 1-linjer for en bestemt bil.' },
      decimal('km', 'Kørte km', 'Scope 1-linjer angivet i km; mængden i liter regnes ud fra bilens km/l.'),
    ],
  },
  {
    name: n('pendling'),
    label: 'Pendlerundersøgelse',
    pluralLabel: 'Pendlerundersøgelser',
    description: 'En pendlerundersøgelse (kategori 7). Svarene pr. transportform ligger som JSON.',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: false },
    columns: [
      company,
      date('dato', 'Dato', true),
      // What the answers describe, which is not when they were given (ADR 0050).
      date('daekkerfra', 'Dækker fra'),
      date('daekkertil', 'Dækker til'),
      { kind: 'integer', name: n('medarbejdere'), label: 'Medarbejdere', min: 0, max: 1_000_000 },
      { kind: 'integer', name: n('besvarelser'), label: 'Besvarelser', min: 0, max: 1_000_000 },
      decimal('arbejdsuger', 'Arbejdsuger pr. år'),
      { kind: 'memo', name: n('svar'), label: 'Svar pr. transportform (JSON)', maxLength: 20_000 },
    ],
  },
  {
    name: n('investering'),
    label: 'Investering',
    pluralLabel: 'Investeringer',
    description: 'En investering med ejerandel på højst 50 % (kategori 15).',
    primary: { name: n('selskab'), label: 'Selskab', maxLength: 200, required: false },
    columns: [
      company,
      date('dato', 'Dato', true),
      decimal('ejerandel', 'Ejerandel (%)'),
      {
        kind: 'choice', name: n('regnskabsmetode'), label: 'Regnskabsmæssig behandling',
        options: [option(1, 'Associeret', 'Ass.'), option(2, 'Andre investeringer', 'Other investments')],
      },
      text('klimametode', 'Klimametode', 200),
      text('datakilde', 'Datakilde', 200),
      {
        kind: 'choice', name: n('grundlag'), label: 'Grundlag',
        options: [option(1, 'CO2e', 'CO2e'), option(2, 'Omsætning', 'Revenue'), option(3, 'Investering', 'Investment')],
      },
      decimal('udledningkg', 'Selskabets udledning (kg CO2e)'),
      // Revenue was stored in units until 2026-11-18. A decimal column stops at 100 bn, and a large
      // investee's revenue doesn't, so it's now stored in thousands (docs/adr/0024). The unit
      // columns are still read for rows saved before, and emptied when the row is next saved.
      decimal('omsaetningdkk', 'Omsætning (DKK)'),
      decimal('omsaetninglokal', 'Omsætning (lokal valuta)'),
      decimal('omsaetningtdkk', 'Omsætning (t.DKK)', 'Omsætningen i tusind DKK.'),
      decimal('omsaetningtlokal', 'Omsætning (t. lokal valuta)', 'Omsætningen i tusind enheder af den lokale valuta.'),
      text('lokalvaluta', 'Lokal valuta', 3),
      decimal('kurs', 'Kurs (DKK pr. enhed)'),
      decimal('investeringdkk', 'Investeringsbeløb (DKK)', 'Beløbet investeret i selskabet (grundlag Investering).'),
      decimal('faktorpreur', 'Faktor (kg CO2e pr. EUR)'),
      text('faktorkilde', 'Faktorkilde', 200),
      text('land', 'Land', 100),
      text('faktorid', 'Faktor', 100, 'Spendfaktoren fra faktortabellen. Tom: investeringens egen faktor (kg CO2e pr. EUR).'),
      text('organisationid', 'OrganizationID', 50, 'Selskabets nøgle i koncernsystemet, når investeringen er importeret derfra.'),
      text('forretningsomraade', 'Forretningsområde', 100, 'Selskabets BusinessArea i koncernsystemet, fx Apparel.'),
      date('ejetfra', 'Ejet fra'),
      date('ejettil', 'Ejet til'),
      // Left out on purpose, with the reason, and marked complete (docs/adr/0038).
      { kind: 'boolean', name: n('medtagesikke'), label: 'Medtages ikke', trueLabel: 'Ja', falseLabel: 'Nej', default: false },
      text('begrundelse', 'Begrundelse', 500, 'Hvorfor investeringen ikke medtages.'),
      { kind: 'boolean', name: n('faerdig'), label: 'Færdig', trueLabel: 'Ja', falseLabel: 'Nej', default: false, description: 'Beregningen er endelig.' },
    ],
  },
  {
    name: n('faktoraar'),
    label: 'Faktorår',
    pluralLabel: 'Faktorår',
    description: 'Et år, virksomheden selv har tilføjet til en faktorserie, fordi den indbyggede tabel endnu ikke har året (ADR 0052).',
    primary: { name: n('familie'), label: 'Familie', maxLength: 100, required: true },
    columns: [
      company,
      { kind: 'integer', name: n('aar'), label: 'År', min: 1990, max: 2100 },
      decimal('faktoraarvaerdi', 'Værdi'),
      text('faktoraarkilde', 'Kildeangivelse', 400),
    ],
  },
  {
    name: n('faktorkilde'),
    label: 'Faktorkilde',
    pluralLabel: 'Faktorkilder',
    description: 'Den valgte kilde for en faktor i en virksomheds regnskab. Uden række bruges den indbyggede tabel.',
    primary: { name: n('faktorid'), label: 'Faktor', maxLength: 100, required: true },
    columns: [
      company,
      {
        kind: 'choice', name: n('kildetype'), label: 'Kilde', required: true,
        options: [option(1, 'Publikation', 'publication'), option(2, 'Anden kilde', 'manual'), option(3, 'API', 'api')],
      },
      text('publikation', 'Publikation', 100),
      decimal('vaerdi', 'Værdi'),
      text('kildetekst', 'Kildeangivelse', 400),
      text('kildedato', 'Kildens dato', 10),
      text('udbyder', 'API-udbyder', 100),
      text('forespoergsel', 'API-forespørgsel', 400),
      text('hentet', 'Hentet', 40),
    ],
  },
  {
    name: n('relevans'),
    label: 'Relevans',
    pluralLabel: 'Relevans',
    description: 'Om en Scope 3-kategori er relevant for virksomheden, og hvorfor.',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: false },
    columns: [
      company,
      { kind: 'integer', name: n('kategori'), label: 'Kategori', min: 1, max: 15 },
      { kind: 'boolean', name: n('relevant'), label: 'Relevant', trueLabel: 'Ja', falseLabel: 'Nej', default: false },
      { kind: 'memo', name: n('begrundelse'), label: 'Begrundelse', maxLength: 4_000 },
    ],
  },
  {
    name: n('indekspunkt'),
    label: 'Indeksværdi',
    pluralLabel: 'Indeksværdier',
    description: 'En prisindeksværdi for et år, til indeksregulering af spendlinjer.',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: false },
    columns: [
      company,
      text('serie', 'Indeksserie', 100),
      { kind: 'integer', name: n('aar'), label: 'År', min: 1900, max: 2100 },
      decimal('vaerdi', 'Værdi'),
    ],
  },
  {
    name: n('prisaar'),
    label: 'Faktorens prisår',
    pluralLabel: 'Faktorernes prisår',
    description: 'Basisåret for en spendfaktors priser, og evt. faktorens egen indeksserie.',
    primary: { name: n('faktorid'), label: 'Faktor', maxLength: 100, required: true },
    columns: [
      company,
      { kind: 'integer', name: n('basisaar'), label: 'Basisår', min: 1900, max: 2100 },
      text('serie', 'Indeksserie', 100),
    ],
  },
  {
    name: n('import'),
    label: 'Import',
    pluralLabel: 'Importer',
    description: 'En indlæst fil med posteringer fra kontoplanen.',
    primary: { name: n('filnavn'), label: 'Filnavn', maxLength: 260, required: false },
    columns: [
      company,
      { kind: 'datetime', name: n('importeret'), label: 'Importeret' },
      { kind: 'integer', name: n('antal'), label: 'Antal posteringer', min: 0, max: 10_000_000 },
    ],
  },
  {
    name: n('postering'),
    label: 'Postering',
    pluralLabel: 'Posteringer',
    description: 'En postering fra kontoplanen, med en evt. manuel handling som kolonner (ADR 0005).',
    primary: { name: n('tekst'), label: 'Tekst', maxLength: 400, required: false },
    // Belongs to its import, which belongs to the company: a table can have only one parental
    // relationship, and deleting the company still removes its postings through the import.
    columns: [
      { kind: 'lookup', name: n('importid'), label: 'Import', target: n('import'), required: true, onDelete: 'Cascade' },
      date('dato', 'Dato'),
      text('konto', 'Konto', 50),
      text('kontonavn', 'Kontonavn', 200),
      text('leverandoer', 'Leverandør', 200),
      decimal('beloeb', 'Beløb'),
      text('valuta', 'Valuta', 3),
      {
        kind: 'choice', name: n('manuelhandling'), label: 'Manuel handling',
        options: [option(1, 'Tagget', 'tag'), option(2, 'Ekskluderet', 'exclude')],
      },
      text('manuelfaktor', 'Manuel faktor', 100),
      { kind: 'integer', name: n('manuelkategori'), label: 'Manuel kategori', min: 1, max: 15 },
      text('manuelbegrundelse', 'Manuel begrundelse', 400),
    ],
  },
  {
    name: n('ppa'),
    label: 'PPA',
    pluralLabel: 'PPA\u2019er',
    description: 'En power purchase agreement, der d\u00e6kker en m\u00e6ngde el p\u00e5 en lokation. T\u00e6ller kun market-based (ADR 0048).',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: false },
    columns: [
      company,
      { kind: 'lookup', name: n('lokationid'), label: 'Lokation', target: n('lokation'), required: true, onDelete: 'Restrict' },
      date('fra', 'Fra', true),
      date('til', 'Til', true),
      decimal('daekketkwh', 'D\u00e6kket (kWh)'),
      decimal('ppafaktor', 'Faktor (kg CO2e/kWh)', 'Nul for en PPA med annullerede certifikater; ellers fra kontrakten.'),
      text('ppakilde', 'Kilde', 400, 'Hvor tallet kommer fra: kontrakten, annulleringsopg\u00f8relsen.'),
    ],
  },
  {
    name: n('ppadokument'),
    label: 'PPA-dokument',
    pluralLabel: 'PPA-dokumenter',
    description: 'Dokumentation for en PPA, fx kontrakten eller annulleringsopg\u00f8relsen (ADR 0048).',
    primary: { name: n('navn'), label: 'Filnavn', maxLength: 260, required: false },
    separate: true,
    // Belongs to its PPA, which belongs to the company: one parental relationship per table, so a
    // PPA's documents need their own table like lines' and surveys' do.
    columns: [
      { kind: 'lookup', name: n('ppaid'), label: 'PPA', target: n('ppa'), required: true, onDelete: 'Cascade' },
      { kind: 'file', name: n('fil'), label: 'Fil', maxSizeKB: FILE_MAX_KB },
      { kind: 'integer', name: n('stoerrelse'), label: 'St\u00f8rrelse (bytes)', min: 0, max: 2_147_483_647 },
      text('filtype', 'Filtype', 200),
    ],
  },
  {
    name: n('dokument'),
    label: 'Dokument',
    pluralLabel: 'Dokumenter',
    description: 'Dokumentation for en investering, fx selskabets egen ESG-rapport (ADR 0029).',
    primary: { name: n('navn'), label: 'Filnavn', maxLength: 260, required: false },
    separate: true,
    // Belongs to its investment, which belongs to the company, like a posting to its import.
    columns: [
      { kind: 'lookup', name: n('investeringid'), label: 'Investering', target: n('investering'), required: true, onDelete: 'Cascade' },
      { kind: 'file', name: n('fil'), label: 'Fil', maxSizeKB: FILE_MAX_KB },
      { kind: 'integer', name: n('stoerrelse'), label: 'Størrelse (bytes)', min: 0, max: 2_147_483_647 },
      text('filtype', 'Filtype', 200),
    ],
  },
  {
    name: n('linjedokument'),
    label: 'Linjedokument',
    pluralLabel: 'Linjedokumenter',
    description: 'Dokumentation for en Scope 3-linje, fx en faktura eller en leverandørs opgørelse (ADR 0035).',
    primary: { name: n('navn'), label: 'Filnavn', maxLength: 260, required: false },
    separate: true,
    // Belongs to its line, which belongs to the company; a table can have only one parental
    // relationship, so lines and surveys each have their own document table.
    columns: [
      { kind: 'lookup', name: n('linjeid'), label: 'Linje', target: n('linje'), required: true, onDelete: 'Cascade' },
      { kind: 'file', name: n('fil'), label: 'Fil', maxSizeKB: FILE_MAX_KB },
      { kind: 'integer', name: n('stoerrelse'), label: 'Størrelse (bytes)', min: 0, max: 2_147_483_647 },
      text('filtype', 'Filtype', 200),
    ],
  },
  {
    name: n('pendlingsdokument'),
    label: 'Pendlerdokument',
    pluralLabel: 'Pendlerdokumenter',
    description: 'Dokumentation for en pendlerundersøgelse, fx svarene (ADR 0035).',
    primary: { name: n('navn'), label: 'Filnavn', maxLength: 260, required: false },
    separate: true,
    columns: [
      { kind: 'lookup', name: n('pendlingid'), label: 'Pendlerundersøgelse', target: n('pendling'), required: true, onDelete: 'Cascade' },
      { kind: 'file', name: n('fil'), label: 'Fil', maxSizeKB: FILE_MAX_KB },
      { kind: 'integer', name: n('stoerrelse'), label: 'Størrelse (bytes)', min: 0, max: 2_147_483_647 },
      text('filtype', 'Filtype', 200),
    ],
  },
  {
    name: n('regel'),
    label: 'Regel',
    pluralLabel: 'Regler',
    description: 'En regel, der tagger eller ekskluderer posteringer. Den første regel, der passer, vinder.',
    primary: { name: n('navn'), label: 'Navn', maxLength: 200, required: true },
    columns: [
      company,
      { kind: 'integer', name: n('raekkefoelge'), label: 'Rækkefølge', min: 0, max: 1_000_000, description: 'Lavest først; den første regel, der passer, vinder.' },
      { kind: 'choice', name: n('regeltype'), label: 'Type', required: true, options: [option(1, 'Tag', 'tag'), option(2, 'Ekskludér', 'exclude')] },
      { kind: 'boolean', name: n('aktiv'), label: 'Aktiv', trueLabel: 'Ja', falseLabel: 'Nej', default: true },
      { kind: 'memo', name: n('betingelser'), label: 'Betingelser (JSON)', maxLength: 20_000 },
      text('faktorid', 'Faktor', 100),
      { kind: 'integer', name: n('kategori'), label: 'Kategori', min: 1, max: 15 },
      text('begrundelse', 'Begrundelse', 400),
      // A row with a RegelID is the company's change to one of the ESG owner's posting rules
      // (ADR 0018), not an exception: it has no conditions and uses the columns below.
      text('standardregel', 'Standardregel', 20, 'RegelID på den posteringsregel, rækken ændrer (fx R33). Tom for en undtagelse.'),
      {
        kind: 'choice', name: n('handling'), label: 'Handling (standardregel)',
        options: [option(1, 'Udelad', 'exclude'), option(2, 'Medtag', 'include'), option(3, 'Medtag – review', 'review'), option(4, 'Afventer', 'pending')],
        description: 'Den ændrede handling for standardreglen. Bruges kun, når Standardregel er udfyldt.',
      },
      { kind: 'integer', name: n('flyttil'), label: 'Flyt til kategori', min: 1, max: 15, description: 'Standardreglen flytter posteringen til denne Scope 3-kategori. Tom beholder kontoens.' },
      date('aendret', 'Ændret'),
    ],
  },
]

/** The tables the group store loads and saves: all but the separate ones. */
export const storedTables = tables.filter((t) => !t.separate)

/**
 * Where each part of a company's account is stored. Typed against AccountData, so a new part
 * of the account doesn't type-check until it's given a table here.
 */
export const accountStorage: Record<keyof AccountData, { table: string; note?: string } | null> = {
  version: null,
  periods: { table: n('regnskabsperiode') },
  vehicles: { table: n('koeretoej') },
  scope1Lines: { table: n('linje') },
  locations: { table: n('lokation') },
  scope2Lines: { table: n('linje') },
  factorSources: { table: n('faktorkilde') },
  addedFactorYears: { table: n('faktoraar') },
  relevance: { table: n('relevans') },
  category3Params: { table: n('klimaregnskab') },
  cat1Lines: { table: n('linje') },
  cat4Lines: { table: n('linje') },
  cat4SpendLines: { table: n('linje') },
  cat5Lines: { table: n('linje') },
  cat6Lines: { table: n('linje') },
  surveys: { table: n('pendling') },
  investments: { table: n('investering') },
  ppas: { table: n('ppa'), note: 'documents in hlesg_ppadokument' },
  deflation: { table: n('klimaregnskab'), note: 'active and series on the account; values in hlesg_indekspunkt, base years in hlesg_prisaar' },
  ledger: { table: n('postering'), note: 'with hlesg_import and hlesg_regel' },
}
