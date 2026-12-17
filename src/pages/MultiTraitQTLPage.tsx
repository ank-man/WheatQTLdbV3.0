import { useMemo, useState } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import PageHero from '../components/PageHero'
import DataTable from '../components/DataTable'
import AsyncBoundary from '../components/AsyncBoundary'
import GlossaryHeader from '../components/GlossaryHeader'
import MarkerCell from '../components/MarkerCell'
import CandidateGeneCell from '../components/CandidateGeneCell'
import { useCSV } from '../lib/useCSV'
import { QTLRecord } from '../lib/types'
import { isMultiTraitQTL, multiTraitList } from '../lib/map'
import { referenceUrl } from '../lib/externalLinks'

// "Grain yield_M_17", "Grain yield_S_18" ... are one trait in several
// environments; show and count the trait once.
const ENV = /[_\s]+(?:[A-Za-z]{1,3}[_\s]*)?\d{2,4}$/
function distinctTraits(r: QTLRecord): string[] {
  const seen = new Map<string, string>()
  for (const item of multiTraitList(r)) {
    let t = item, prev = ''
    while (t && t !== prev) { prev = t; t = t.replace(ENV, '').trim() }
    if (t && t.length > 1) seen.set(t.toLowerCase(), t)
  }
  return Array.from(seen.values())
}

type MTRow = QTLRecord & { traits_list: string[]; n_distinct: number }

interface WithinStudyRecord {
  mt_id: string; species: string; chromosome: string; associated_markers: string; position_interval: string
  n_traits: string; traits: string; categories: string; n_records: string; qtl_names: string; method: string
  reference: string; doi: string; year: string
}

const refCell = (r: { reference?: string; doi?: string }) => {
  const url = referenceUrl(r.doi, r.reference)
  return url ? <a className="underline" href={url} target="_blank" rel="noreferrer">{r.reference || r.doi}</a> : (r.reference || '')
}

const withinColumns: ColumnDef<WithinStudyRecord, any>[] = [
  { accessorKey: 'mt_id', header: 'ID' },
  { accessorKey: 'chromosome', header: () => <GlossaryHeader label="Chr" term="chromosome" /> },
  {
    accessorKey: 'associated_markers',
    header: () => <GlossaryHeader label="Shared marker / interval" term="associated_markers" />,
    cell: ({ row }) => <MarkerCell value={row.original.associated_markers} chromosome={row.original.chromosome} reference={row.original.reference} />,
  },
  { id: 'n_traits', header: 'Traits (n)', accessorFn: (r) => Number(r.n_traits) },
  {
    accessorKey: 'traits', header: 'Co-mapped traits',
    cell: ({ getValue }) => (
      <div className="flex max-w-[34rem] flex-wrap gap-1">
        {String(getValue() ?? '').split('; ').filter(Boolean).map((t, i) => <span key={i} className="badge">{t}</span>)}
      </div>
    ),
  },
  { accessorKey: 'categories', header: () => <GlossaryHeader label="Trait category" term="trait" /> },
  { id: 'n_records', header: 'Records', accessorFn: (r) => Number(r.n_records) },
  { accessorKey: 'qtl_names', header: () => <GlossaryHeader label="QTL / MTA" term="mta" /> },
  { accessorKey: 'position_interval', header: () => <GlossaryHeader label="Position / Interval" term="position_interval" /> },
  { accessorKey: 'method', header: () => <GlossaryHeader label="Method" term="method" /> },
  { accessorKey: 'year', header: 'Year' },
  { accessorKey: 'reference', header: 'Reference', cell: ({ row }) => refCell(row.original) },
]

const columns: ColumnDef<MTRow, any>[] = [
  { accessorKey: 'species', header: 'Species' },
  { accessorKey: 'trait', header: () => <GlossaryHeader label="Trait category" term="trait" /> },
  { id: 'n_distinct', header: 'Traits (n)', accessorFn: (r) => r.n_distinct },
  {
    accessorKey: 'parameter',
    header: () => <GlossaryHeader label="Co-mapped parameters/traits" term="parameter" />,
    cell: ({ row }) => (
      <div className="flex max-w-[34rem] flex-wrap gap-1">
        {row.original.traits_list.map((item, i) => (
          <span key={i} className="badge">{item}</span>
        ))}
      </div>
    ),
  },
  { accessorKey: 'qtl_name', header: () => <GlossaryHeader label="QTL / MTA" term="mta" /> },
  { accessorKey: 'chromosome', header: () => <GlossaryHeader label="Chr" term="chromosome" /> },
  { accessorKey: 'position_interval', header: () => <GlossaryHeader label="Position / Interval" term="position_interval" /> },
  {
    accessorKey: 'associated_markers',
    header: () => <GlossaryHeader label="Markers" term="associated_markers" />,
    cell: ({ row }) => <MarkerCell value={row.original.associated_markers} chromosome={row.original.chromosome} reference={row.original.reference} />,
  },
  { accessorKey: 'pve', header: () => <GlossaryHeader label="PVE / R²" term="pve" /> },
  {
    accessorKey: 'candidate_gene',
    header: () => <GlossaryHeader label="Cand. Gene" term="candidate_gene" />,
    cell: ({ getValue }) => <CandidateGeneCell value={getValue()} />,
  },
  { accessorKey: 'method', header: () => <GlossaryHeader label="Method" term="method" /> },
  {
    accessorKey: 'reference',
    header: 'Reference',
    cell: ({ row }) => {
      const r = row.original
      const url = referenceUrl(r.doi, r.reference)
      return url ? <a className="underline" href={url} target="_blank" rel="noreferrer">{r.reference || r.doi}</a> : (r.reference || '')
    },
  },
]

export default function MultiTraitQTLPage() {
  const { data, loading, error } = useCSV<QTLRecord>('qtl.csv')
  const multiTrait = useMemo<MTRow[]>(() => data.filter(isMultiTraitQTL).map((r) => {
    const traits_list = distinctTraits(r)
    return { ...r, traits_list, n_distinct: traits_list.length }
  }), [data])
  const within = useCSV<WithinStudyRecord>('multitrait_within_study.csv')
  const [tab, setTab] = useState<'curated' | 'within'>('curated')
  const byCategory = useMemo(() => {
    const m = new Map<string, number>()
    multiTrait.forEach((r) => m.set(r.trait, (m.get(r.trait) ?? 0) + 1))
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1])
  }, [multiTrait])

  return (
    <div>
      <PageHero
        eyebrow="Data"
        title="Multi-trait (pleiotropic) QTL"
        subtitle="QTL/MTA loci reported against two or more co-mapped traits or parameters in the same study - e.g. a single locus affecting both grain Zn and Fe content, or both heading date and flowering date."
        variant="side"
      />
      <AsyncBoundary loading={loading || within.loading} error={error ?? within.error}>
        <div className="mb-4 inline-flex flex-wrap rounded border border-wheat-200 bg-wheat-100 p-1">
          {([
            ['curated', `Curated multi-trait QTL (${multiTrait.length.toLocaleString()})`],
            ['within', `Co-mapped within studies, all traits (${within.data.length.toLocaleString()})`],
          ] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${tab === k ? 'bg-white text-wheat-900 shadow-sm' : 'text-wheat-600 hover:text-wheat-900'}`}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'curated' ? (
          <>
            <p className="mb-4 text-sm text-wheat-600">
              <span className="font-semibold text-wheat-900">{multiTrait.length.toLocaleString()}</span> of{' '}
              {data.length.toLocaleString()} QTL/MTA records are curated multi-trait QTL
              {byCategory.length > 0 && <> ({byCategory.map(([c, n]) => `${c} ${n.toLocaleString()}`).join(' · ')})</>}.
              Each row is one locus reported against two or more co-mapped traits or parameters; the Traits (n) column
              counts distinct traits, with trait&nbsp;&times;&nbsp;environment repeats of one trait counted once. The
              Trait category is the curators' file the locus comes from. For co-mapped loci of every other trait, open
              the <em>Co-mapped within studies</em> tab.
            </p>
            <DataTable data={multiTrait} columns={columns} filename="wheatqtldb_multitrait_qtl.csv" />
          </>
        ) : (
          <>
            <p className="mb-4 text-sm text-wheat-600">
              Computed from the whole QTL/MTA table: loci that one study reported for two or more different traits at
              the same marker (or flanking-marker pair) on the same chromosome. One trait measured in several
              environments counts once. <span className="font-semibold text-wheat-900">{within.data.filter((r) => r.categories.includes(';')).length.toLocaleString()}</span>{' '}
              of these loci span two or more trait categories (for example yield and drought tolerance). Each row lists
              the QTL/MTA records it groups, which stay in the main table.
            </p>
            <DataTable data={within.data} columns={withinColumns} filename="wheatqtldb_multitrait_within_studies.csv" />
          </>
        )}
      </AsyncBoundary>
    </div>
  )
}
