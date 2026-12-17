import { useEffect, useMemo, useState } from 'react'
import PutativeCell from '../components/PutativeCell'
import { useSearchParams } from 'react-router-dom'
import { ColumnDef } from '@tanstack/react-table'
import { Filter, RotateCcw } from 'lucide-react'
import PageHero from '../components/PageHero'
import DataTable from '../components/DataTable'
import AsyncBoundary from '../components/AsyncBoundary'
import GlossaryHeader from '../components/GlossaryHeader'
import MarkerCell from '../components/MarkerCell'
import ExpressionLink, { loadCounts } from '../components/ExpressionLink'
import LocusPanel from '../components/LocusPanel'
import { Region, chrOfGene, findGenes, recordRegion } from '../lib/expression'
import CandidateGeneCell from '../components/CandidateGeneCell'
import { useCSV } from '../lib/useCSV'
import { QTLRecord, EpistaticRecord, MetaQTLRecord, CandidateGeneRecord } from '../lib/types'
import { columns as epistaticColumns } from './EpistaticPage'
import { columns as metaColumns } from './MetaQTLPage'
import { columns as geneColumns } from './CandidateGenesPage'
import { TraitCategory } from '../lib/map'
import { referenceUrl } from '../lib/externalLinks'
import { TRAIT_CATEGORIES, TRAIT_SUBCATEGORIES, TRAIT_MAJOR_CLASSES, TRAIT_HIERARCHY,
  normalizeTrait, normalizeSubTrait, normalizeSpecies, isMultiTraitQTL, majorClassOf } from '../lib/map'

interface Filters {
  q: string
  species: string
  majorClass: string
  trait: string
  subTrait: string
  chromosome: string
  subgenome: string
  pveMin: string
  pveMax: string
  hasCandidateGene: boolean
  multiTraitOnly: boolean
}

const EMPTY: Filters = {
  q: '', species: '', majorClass: '', trait: '', subTrait: '', chromosome: '', subgenome: '',
  pveMin: '', pveMax: '', hasCandidateGene: false, multiTraitOnly: false,
}

function uniqueValues<T>(rows: T[], key: keyof T): string[] {
  const set = new Set<string>()
  rows.forEach((r) => {
    const v = String((r as any)[key] ?? '').trim()
    if (v) set.add(v)
  })
  return Array.from(set).sort()
}

// Some records list more than one species in a single field, joined with
// ";" or "/" (interspecific-population studies). Split those out so the
// dropdown offers each real species exactly once instead of also listing
// every combined-string variant as its own separate (and mostly redundant)
// option; a record whose field contains a species still matches it via
// speciesMatches() below.
function uniqueSpecies<T>(rows: T[], key: keyof T): string[] {
  const set = new Set<string>()
  rows.forEach((r) => {
    String((r as any)[key] ?? '')
      .split(/[;/]/)
      .map((s) => normalizeSpecies(s))
      .filter(Boolean)
      .forEach((s) => set.add(s))
  })
  return Array.from(set).sort()
}

function speciesMatches(fieldValue: string, selected: string): boolean {
  if (!selected) return true
  return fieldValue.split(/[;/]/).map((s) => normalizeSpecies(s)).includes(selected)
}

// A QTL record with the classification the filters work on attached. The
// Trait filter, the Trait column and the Statistics page all read `category`,
// so a row that passes the filter always shows the trait that was selected.
// `trait` (the label typed in the source spreadsheet) is kept for free-text
// search and is in the CSV export.
type Row = QTLRecord & { category: TraitCategory; sub_trait: string }

const columns: ColumnDef<Row, any>[] = [
  { accessorKey: 'species', header: 'Species' },
  { accessorKey: 'category', header: () => <GlossaryHeader label="Trait" term="trait" /> },
  { accessorKey: 'parameter', header: () => <GlossaryHeader label="Parameter" term="parameter" /> },
  { accessorKey: 'qtl_name', header: () => <GlossaryHeader label="QTL / MTA" term="mta" /> },
  { accessorKey: 'chromosome', header: () => <GlossaryHeader label="Chr" term="chromosome" /> },
  { accessorKey: 'position_interval', header: () => <GlossaryHeader label="Position / Interval" term="position_interval" /> },
  {
    accessorKey: 'associated_markers',
    header: () => <GlossaryHeader label="Markers" term="associated_markers" />,
    cell: ({ row }) => <MarkerCell value={row.original.associated_markers} chromosome={row.original.chromosome} reference={row.original.reference} />,
  },  {
    id: 'expression',
    header: () => <GlossaryHeader label="Expression" term="expression" />,
    cell: ({ row }) => <ExpressionLink id={row.original.id} candidate={row.original.candidate_gene} chromosome={row.original.chromosome} trait={normalizeTrait(row.original)} label={row.original.qtl_name || row.original.parameter || 'QTL'}
      fields={[row.original.position_interval, row.original.associated_markers]} />,
  },

  { accessorKey: 'pve', header: () => <GlossaryHeader label="PVE / R²" term="pve" /> },
  {
    accessorKey: 'candidate_gene',
    header: () => <GlossaryHeader label="Cand. Gene" term="candidate_gene" />,
    cell: ({ getValue }) => <CandidateGeneCell value={getValue()} />,
  },
  {
    id: 'putative', meta: { wrap: true }, header: () => <GlossaryHeader label="Putative cand. (by position)" term="putative_candidate" />, enableSorting: false,
    cell: ({ row }) => <PutativeCell id={row.original.id} />,
  },
  { accessorKey: 'method', header: () => <GlossaryHeader label="Method" term="method" /> },
  { accessorKey: 'year', header: 'Year' },
  {
    accessorKey: 'reference', header: 'Reference',
    cell: ({ row }) => {
      const r = row.original
      const url = referenceUrl(r.doi, r.reference)
      return url ? <a className="underline" href={url} target="_blank" rel="noreferrer">{r.reference || r.doi}</a> : (r.reference || '')
    },
  },
]

/**
 * How a free-text query should be read across the datasets.
 *
 * Interaction queries are common - "epistasis", "QTL x QTL", "QxQ",
 * "QTgw-1A x QTgw-7B", "QTL x gene" - and none of those words occur in a QTL
 * record, so a literal search finds nothing. Here the interaction keywords
 * select a dataset (epistatic pairs, candidate genes) and are removed from the
 * text, and "A x B" is matched as a pair: A on one side of an epistatic
 * interaction and B on the other.
 */
type Intent = { text: string; epistatic: boolean; gene: boolean; pair: [string, string] | null }
const X = String.raw`\s*(?:x|×|\*)\s*`
function parseQuery(raw: string): Intent {
  let q = raw.trim().toLowerCase()
  let epistatic = false, gene = false
  const strip = (re: RegExp, flag: () => void) => { if (re.test(q)) { flag(); q = q.replace(re, ' ') } }
  strip(/\b(?:epista\w*|digenic|interacti\w*|q\s*[x×]\s*q)\b/g, () => { epistatic = true })
  strip(new RegExp(String.raw`\bqtls?${X}qtls?(?:${X}(?:genes?|qtls?))*\b`, 'g'), () => { epistatic = true })
  strip(new RegExp(String.raw`\b(?:qtls?|mtas?)${X}genes?\b|\bgenes?${X}qtls?\b`, 'g'), () => { gene = true })
  q = q.replace(/\s+/g, ' ').trim()
  // "A x B" needs spaces around a plain x, so a word such as "Excalibur" is not split.
  const m = q.match(/^(\S+?)(?:\s+x\s+|\s*[×*]\s*)(\S+)$/)
  const pair: [string, string] | null = m ? [m[1], m[2]] : null
  if (pair) epistatic = true
  return { text: pair ? '' : q, epistatic, gene, pair }
}

const blobOf = (...xs: unknown[]) => xs.map((x) => String(x ?? '').toLowerCase()).join(' ')

type Tab = 'qtl' | 'epistatic' | 'metaqtl' | 'genes'

const BOOLEAN_FILTERS: (keyof Filters)[] = ['hasCandidateGene', 'multiTraitOnly']

/**
 * A query that names a place rather than words: a region ("6A:580-590", "6A:580-590 Mb", "6A:580000000-590000000")
 * or a RefSeq gene id. Bare numbers below 2,000 are read as Mb, since no QTL interval is that short in bp.
 */
export function parseLocus(raw: string): { region: Region; gene?: string } | null {
  const s = raw.replace(/,/g, '').trim()
  const g = s.match(/^TraesCS[1-7][ABD]0[12]G\d{6}$/i)
  if (g) return { region: { chr: chrOfGene(s)!, start: 0, end: 0 }, gene: s }
  const m = s.match(/^(?:chr)?([1-7][ABD])\s*[: ]\s*([\d.]+)\s*(?:[-–]\s*([\d.]+))?\s*(mb|kb|bp)?$/i)
  if (!m) return null
  const a0 = parseFloat(m[2]), b0 = m[3] ? parseFloat(m[3]) : a0
  const unit = (m[4] || (Math.max(a0, b0) < 2000 ? 'mb' : 'bp')).toLowerCase()
  const k = unit === 'mb' ? 1e6 : unit === 'kb' ? 1e3 : 1
  let a = Math.min(a0, b0) * k, b = Math.max(a0, b0) * k
  if (a === b) { a -= 1e6; b += 1e6 }
  return { region: { chr: m[1].toUpperCase(), start: Math.max(0, Math.round(a)), end: Math.round(b) } }
}
const overlaps = (r: Region | null, q: Region) => !!r && r.chr === q.chr && r.start < q.end && r.end > q.start

export default function AdvancedSearch() {
  const { data: records, loading, error } = useCSV<QTLRecord>('qtl.csv')
  const epi = useCSV<EpistaticRecord>('epistatic.csv')
  const meta = useCSV<MetaQTLRecord>('metaqtl.csv')
  const genes = useCSV<CandidateGeneRecord>('candidate_genes.csv')
  const [tab, setTab] = useState<Tab>('qtl')
  const [params, setParams] = useSearchParams()
  const [f, setF] = useState<Filters>(() => {
    const next: Filters = { ...EMPTY }
    ;(Object.keys(EMPTY) as (keyof Filters)[]).forEach((k) => {
      const v = params.get(k as string)
      if (v !== null) (next[k] as any) = BOOLEAN_FILTERS.includes(k) ? v === '1' : v
    })
    return next
  })

  useEffect(() => {
    const next = new URLSearchParams()
    ;(Object.entries(f) as [keyof Filters, any][]).forEach(([k, v]) => {
      if (typeof v === 'boolean') { if (v) next.set(k as string, '1') }
      else if (v) next.set(k as string, String(v))
    })
    setParams(next, { replace: true })
  }, [f, setParams])

  const data = useMemo<Row[]>(
    () => records.map((r) => ({ ...r, category: normalizeTrait(r), sub_trait: normalizeSubTrait(r) ?? '' })),
    [records]
  )

  const speciesOpts = useMemo(() => uniqueSpecies(data, 'species'), [data])
  // The trait options are the fixed categories (TRAIT_CATEGORIES), not raw
  // per-row trait strings, which vary in spelling/case across source files.
  // "Trait class" is the main trait of the curators' table and "Trait" its
  // sub-category, so the two dropdowns are a strict parent/child pair.
  const majorOpts = useMemo(() => {
    const present = new Set(data.map((r) => majorClassOf(r.category)))
    return TRAIT_MAJOR_CLASSES.filter((m) => present.has(m))
  }, [data])

  const traitOpts = useMemo(() => {
    const present = new Set(data.map((r) => r.category))
    const pool = f.majorClass
      ? TRAIT_HIERARCHY[f.majorClass as keyof typeof TRAIT_HIERARCHY] ?? []
      : TRAIT_CATEGORIES
    return pool.filter((cat) => present.has(cat))
  }, [data, f.majorClass])
  const chrOpts = useMemo(() => uniqueValues(data, 'chromosome'), [data])

  // Only offered when the selected Trait has a further breakdown (see
  // TRAIT_SUBCATEGORIES) - Biofortification -> Zn/Fe/Se, Nutrient use
  // efficiency -> N/P/K - and only the values present in the data.
  const subTraitOpts = useMemo(() => {
    const options = TRAIT_SUBCATEGORIES[f.trait as keyof typeof TRAIT_SUBCATEGORIES]
    if (!options) return []
    const present = new Set(data.filter((r) => r.category === f.trait).map((r) => r.sub_trait))
    return options.filter((o) => present.has(o))
  }, [data, f.trait])

  // A filter value that is not one of its dropdown's options (an old bookmark,
  // a link from before the trait classes were renamed) would otherwise keep
  // filtering while the dropdown reads "Any" - a result count that matches
  // nothing on screen. Drop any such value once the data has loaded.
  useEffect(() => {
    if (!data.length) return
    const stale: Partial<Filters> = {}
    if (f.majorClass && !(majorOpts as readonly string[]).includes(f.majorClass)) stale.majorClass = ''
    if (f.trait && !(traitOpts as readonly string[]).includes(f.trait)) stale.trait = ''
    if (f.subTrait && !subTraitOpts.includes(f.subTrait)) stale.subTrait = ''
    if (f.species && !speciesOpts.includes(f.species)) stale.species = ''
    if (f.chromosome && !chrOpts.includes(f.chromosome)) stale.chromosome = ''
    if (Object.keys(stale).length) setF((prev) => ({ ...prev, ...stale }))
  }, [data.length, f, majorOpts, traitOpts, subTraitOpts, speciesOpts, chrOpts])

  const intent = useMemo(() => parseQuery(f.q), [f.q])
  // Region / gene queries: resolve the gene's position, and load the table of usable intervals (records
  // whose numbers are marker IDs for their study are absent from it).
  const locus0 = useMemo(() => parseLocus(f.q), [f.q])
  const [locus, setLocus] = useState<{ region: Region; gene?: string; found?: boolean } | null>(null)
  const [valid, setValid] = useState<Record<string, unknown> | null>(null)
  useEffect(() => {
    let live = true
    if (!locus0) { setLocus(null); return }
    loadCounts().then((c) => live && setValid(c))
    if (!locus0.gene) { setLocus(locus0); return }
    findGenes([locus0.gene]).then(([h]) => live && setLocus(h.gene
      ? { region: { chr: h.gene.chr, start: h.gene.start, end: h.gene.end }, gene: h.gene.id, found: true }
      : { ...locus0, found: false }))
    return () => { live = false }
  }, [locus0])
  const inLocus = (id: string, chr?: string, ...fields: (string | undefined)[]) =>
    !!locus && !!valid && id in valid && overlaps(recordRegion(chr, ...fields), locus.region)

  const filtered = useMemo(() => {
    // An interaction query ("epistasis", "QTL x QTL") has no single-locus answer.
    // "A x B" may also be a cross ("Zinc-Shakti x Kachu"), so it is still looked
    // up literally among QTL records.
    if (intent.epistatic && !intent.pair) return [] as Row[]
    const q = intent.pair ? f.q.trim().toLowerCase() : intent.text
    const pveActive = f.pveMin !== '' || f.pveMax !== ''
    const pMin = f.pveMin !== '' ? Number(f.pveMin) : -Infinity
    const pMax = f.pveMax !== '' ? Number(f.pveMax) : Infinity
    return data.filter((r) => {
      if (!speciesMatches(r.species, f.species)) return false
      if (f.majorClass && majorClassOf(r.category) !== f.majorClass) return false
      if (f.trait && r.category !== f.trait) return false
      if (f.subTrait && r.sub_trait !== f.subTrait) return false
      if (f.chromosome && r.chromosome !== f.chromosome) return false
      if (f.subgenome && !String(r.chromosome ?? '').toUpperCase().endsWith(f.subgenome)) return false
      if (pveActive) {
        // A record with no PVE, or one that is not a single number, cannot be
        // said to fall inside the range, so it is not shown when a range is set.
        const raw = String(r.pve ?? '').trim()
        const p = Number(raw)
        if (raw === '' || Number.isNaN(p) || p < pMin || p > pMax) return false
      }
      if ((f.hasCandidateGene || intent.gene) && !String(r.candidate_gene ?? '').trim()) return false
      if (f.multiTraitOnly && !isMultiTraitQTL(r)) return false
      if (locus0) {
        // a gene id also matches records that name it as their candidate
        const named = locus0.gene && String(r.candidate_gene ?? '').toLowerCase().includes(locus0.gene.toLowerCase())
        if (!named && !inLocus(r.id, r.chromosome, r.position_interval, r.associated_markers)) return false
      } else if (q) {
        const blob = [r.qtl_name, r.category, r.trait, r.parameter, r.associated_markers, r.candidate_gene, r.reference, r.cross, r.population]
          .map((x) => String(x ?? '').toLowerCase()).join(' ')
        if (!blob.includes(q)) return false
      }
      return true
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, f, intent, locus, valid])

  // The same free text, chromosome and subgenome, applied to the other datasets.
  const chrOk = (c?: string) =>
    (!f.chromosome || c === f.chromosome) && (!f.subgenome || String(c ?? '').toUpperCase().endsWith(f.subgenome))
  // The same trait classification as the QTL/MTA tab, so a Trait / Trait class
  // filter selects the same kind of record in every dataset.
  const traitOk = (r: { trait?: string; parameter?: string }) => {
    if (!f.trait && !f.majorClass && !f.subTrait) return true
    const cat = normalizeTrait(r)
    if (f.majorClass && majorClassOf(cat) !== f.majorClass) return false
    if (f.trait && cat !== f.trait) return false
    if (f.subTrait && (normalizeSubTrait(r) ?? '') !== f.subTrait) return false
    return true
  }

  const epiRows = useMemo(() => {
    if (intent.gene) return [] as EpistaticRecord[]
    return epi.data.filter((r) => {
      if (!speciesMatches(r.species, f.species)) return false
      if (!(chrOk(r.chromosome1) || chrOk(r.chromosome2))) return false
      if (!traitOk(r)) return false
      if (intent.pair) {
        const a = blobOf(r.qtl1, r.markers1, r.chromosome1), b = blobOf(r.qtl2, r.markers2, r.chromosome2)
        const [x, y] = intent.pair
        return (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))
      }
      return !intent.text || blobOf(r.qtl1, r.qtl2, r.markers1, r.markers2, r.trait, r.parameter, r.reference, r.cross, r.population).includes(intent.text)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epi.data, f, intent])

  const metaRows = useMemo(() => {
    if (intent.epistatic || intent.gene) return [] as MetaQTLRecord[]
    return meta.data.filter((r) => speciesMatches(r.species, f.species) && chrOk(r.chromosome) && traitOk(r) &&
      (locus0 ? inLocus(r.id, r.chromosome, r.position_interval, r.associated_markers)
        || (!!locus0.gene && String(r.candidate_gene ?? '').toLowerCase().includes(locus0.gene.toLowerCase()))
        : !intent.text || blobOf(r.mqtl_name, r.trait, r.parameter, r.associated_markers, r.candidate_gene, r.reference).includes(intent.text)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.data, f, intent, locus, valid])

  const geneRows = useMemo(() => {
    if (intent.epistatic) return [] as CandidateGeneRecord[]
    return genes.data.filter((r) => chrOk(r.chromosome) && traitOk(r) &&
      (!intent.text || blobOf(r.gene, r.trait, r.qtl_name, r.reference).includes(intent.text)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genes.data, f, intent])

  // Open the tab the query is about: an interaction query lands on the epistatic
  // pairs, "QTL x gene" on candidate genes, anything else on QTL/MTA.
  const pairHitsEpistatic = intent.pair ? epiRows.length > 0 : false
  useEffect(() => {
    if (intent.epistatic && (!intent.pair || pairHitsEpistatic)) setTab('epistatic')
    else if (intent.gene) setTab('genes')
    else setTab('qtl')
  }, [intent.epistatic, intent.gene, intent.pair, pairHitsEpistatic])

  // What the current result is made of, by trait - so the count can be read
  // against the Statistics page and it is visible that a trait filter left
  // only that trait.
  const breakdown = useMemo(() => {
    const m = new Map<string, number>()
    filtered.forEach((r) => m.set(r.category, (m.get(r.category) ?? 0) + 1))
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1])
  }, [filtered])

  const activeCount = Object.entries(f).filter(([, v]) => (typeof v === 'boolean' ? v : Boolean(v))).length

  return (
    <div>
      <PageHero
        eyebrow="Search"
        title="Advanced Search"
        subtitle="Combine free text with categorical and numeric filters. Results are shown for QTL/MTA, epistatic (QTL × QTL) pairs, MetaQTL and candidate genes; a region (6A:580-590 Mb) or gene ID (TraesCS2B02G008900) finds the QTL whose physical interval covers it; interaction queries such as epistasis, QTL x QTL or QTL x gene are understood."
        variant="side"
      />
      <AsyncBoundary loading={loading} error={error}>
        <div className="card mb-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold"><Filter className="h-4 w-4" /> Filters {activeCount > 0 && <span className="badge">{activeCount} active</span>}</h2>
            <button className="btn" onClick={() => setF(EMPTY)} disabled={activeCount === 0}>
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            <Field label="Free-text">
              <input className="input" placeholder="QTL, marker, gene ID, region (6A:580-590 Mb), reference, epistasis, QTL x QTL…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            </Field>
            <Field label="Species">
              <Select value={f.species} onChange={(v) => setF({ ...f, species: v })} options={speciesOpts} />
            </Field>
            <Field label="Trait class">
              <Select
                value={f.majorClass}
                onChange={(v) => setF({ ...f, majorClass: v, trait: '', subTrait: '' })}
                options={majorOpts as unknown as string[]}
              />
            </Field>
            <Field label="Trait">
              <Select value={f.trait} onChange={(v) => setF({ ...f, trait: v, subTrait: '' })} options={traitOpts} />
            </Field>
            {subTraitOpts.length > 0 && (
              <Field label="Sub-trait">
                <Select value={f.subTrait} onChange={(v) => setF({ ...f, subTrait: v })} options={subTraitOpts} />
              </Field>
            )}
            <Field label="Chromosomes">
              <Select value={f.chromosome} onChange={(v) => setF({ ...f, chromosome: v })} options={chrOpts} />
            </Field>
            <Field label="Subgenomes">
              <Select value={f.subgenome} onChange={(v) => setF({ ...f, subgenome: v })} options={['A', 'B', 'D']} />
            </Field>
            <Field label="PVE / R² (%)">
              <div className="flex gap-2">
                <input className="input" type="number" placeholder="min" value={f.pveMin} onChange={(e) => setF({ ...f, pveMin: e.target.value })} />
                <input className="input" type="number" placeholder="max" value={f.pveMax} onChange={(e) => setF({ ...f, pveMax: e.target.value })} />
              </div>
            </Field>
            <Field label="Other">
              <div className="flex flex-col gap-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={f.hasCandidateGene} onChange={(e) => setF({ ...f, hasCandidateGene: e.target.checked })} />
                  Has candidate gene
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={f.multiTraitOnly} onChange={(e) => setF({ ...f, multiTraitOnly: e.target.checked })} />
                  Multi-trait (pleiotropic) QTL only
                </label>
              </div>
            </Field>
          </div>
        </div>

        {locus0 && <LocusPanel locus={locus} query={f.q} nQtl={filtered.length} nMeta={metaRows.length} />}

        <div className="mb-3 inline-flex flex-wrap rounded border border-wheat-200 bg-wheat-100 p-1">
          {([
            ['qtl', `QTL / MTA (${filtered.length.toLocaleString()})`],
            ['epistatic', `Epistatic QTL × QTL (${epiRows.length.toLocaleString()})`],
            ['metaqtl', `MetaQTL (${metaRows.length.toLocaleString()})`],
            ['genes', `Candidate genes (${geneRows.length.toLocaleString()})`],
          ] as [Tab, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${tab === k ? 'bg-white text-wheat-900 shadow-sm' : 'text-wheat-600 hover:text-wheat-900'}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'qtl' ? (
          <>
            <div className="mb-3 text-sm text-wheat-700">
              <strong className="text-wheat-900">{filtered.length.toLocaleString()}</strong> of{' '}
              {data.length.toLocaleString()} QTL records match
              {breakdown.length > 0 && breakdown.length <= 8 && (
                <span className="text-wheat-600">
                  {': '}{breakdown.map(([name, n]) => `${name} ${n.toLocaleString()}`).join(' · ')}
                </span>
              )}
              {((intent.epistatic && !intent.pair) || intent.gene) && (
                <span className="text-wheat-600"> — this is an interaction query; see the {intent.gene ? 'Candidate genes' : 'Epistatic QTL × QTL'} tab.</span>
              )}
            </div>
            <DataTable data={filtered} columns={columns} filename="wheatqtldb_search.csv" pageSize={50} />
          </>
        ) : (
          <>
            <p className="mb-3 text-sm text-wheat-600">
              The free text, species, chromosome, subgenome and trait filters are applied to this dataset; PVE and the
              check-boxes apply to QTL/MTA only. Interaction queries such as <em>epistasis</em>, <em>QTL x QTL</em>,{' '}
              <em>QTgw x QTkw</em> or <em>QTL x gene</em> are understood.
              {intent.pair && <> Read as a pair: <strong>{intent.pair[0]}</strong> on one side of the interaction and <strong>{intent.pair[1]}</strong> on the other.</>}
            </p>
            {tab === 'epistatic' && <DataTable data={epiRows} columns={epistaticColumns} filename="wheatqtldb_search_epistatic.csv" pageSize={50} />}
            {tab === 'metaqtl' && <DataTable data={metaRows} columns={metaColumns} filename="wheatqtldb_search_metaqtl.csv" pageSize={50} />}
            {tab === 'genes' && <DataTable wrap data={geneRows} columns={geneColumns} filename="wheatqtldb_search_candidate_genes.csv" pageSize={50} />}
          </>
        )}
      </AsyncBoundary>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1 text-xs font-medium uppercase tracking-wider text-wheat-600">{label}</div>
      {children}
    </label>
  )
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Any</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  )
}
