import { ColumnDef } from '@tanstack/react-table'
import PutativeCell from '../components/PutativeCell'
import PageHero from '../components/PageHero'
import DataTable from '../components/DataTable'
import { LocusLink } from '../components/LocusCard'
import AsyncBoundary from '../components/AsyncBoundary'
import GlossaryHeader from '../components/GlossaryHeader'
import MarkerCell from '../components/MarkerCell'
import ExpressionLink from '../components/ExpressionLink'
import { normalizeTrait } from '../lib/map'
import CandidateGeneCell from '../components/CandidateGeneCell'
import { useCSV } from '../lib/useCSV'
import { QTLRecord } from '../lib/types'
import { referenceUrl } from '../lib/externalLinks'

const columns: ColumnDef<QTLRecord, any>[] = [
  { accessorKey: 'id', header: 'ID', cell: ({ getValue }) => <LocusLink id={String(getValue())} /> },
  { accessorKey: 'species', header: 'Species' },
  { accessorKey: 'trait', header: () => <GlossaryHeader label="Trait" term="trait" /> },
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
  { accessorKey: 'cross', header: () => <GlossaryHeader label="Cross" term="cross" /> },
  { accessorKey: 'population', header: () => <GlossaryHeader label="Population" term="population" /> },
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

export default function QTLPage() {
  const { data, loading, error } = useCSV<QTLRecord>('qtl.csv')
  return (
    <div>
      <PageHero
        eyebrow="Data"
        title="QTL / MTA"
        subtitle="QTL identified through interval mapping and marker–trait associations identified by GWAS."
        variant="side"
      />
      <AsyncBoundary loading={loading} error={error}>
        <DataTable data={data} columns={columns} filename="wheatqtldb_qtl.csv" />
      </AsyncBoundary>
    </div>
  )
}
