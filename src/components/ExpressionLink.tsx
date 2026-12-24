import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { recordRegion, regionText } from '../lib/expression'
import { HeatmapButton } from './ExprProfile'
import { dataUrl } from '../lib/dataUrl'

type Counts = Record<string, [number, number, number]>
let counts: Counts | null = null
let pending: Promise<Counts> | null = null
export function loadCounts(): Promise<Counts> {
  if (counts) return Promise.resolve(counts)
  pending ??= fetch(dataUrl(`expression/interval_counts.json`))
    .then((r) => (r.ok ? r.json() : {})).then((j) => (counts = j)).catch(() => (counts = {}))
  return pending
}

/**
 * "Genes" link from a QTL / MetaQTL row to the ranked genes and expression of
 * its physical interval, with the number of genes inside (precomputed by
 * scripts/build_interval_counts.py). Shown only for a base-pair or Mb interval
 * up to 30 Mb that fits on the chromosome; cM positions, and numbers that are marker
 * IDs for that study, get a dash.
 */
export default function ExpressionLink({ id, chromosome, label, trait, fields, candidate }: {
  id?: string; chromosome?: string; label: string; trait?: string; fields: (string | undefined)[]
  /** The record's own candidate-gene text, matched to the interval's genes on the next page. */
  candidate?: string
}) {
  const [c, setC] = useState<Counts | null>(counts)
  useEffect(() => { if (!counts) loadCounts().then(setC) }, [])
  const r = recordRegion(chromosome, ...fields)
  if (!r) return <span className="text-wheat-300" aria-label="no physical interval">—</span>
  const v = id ? c?.[id] : undefined
  // the precomputed counts also hold the study-level check of numeric fields (marker IDs mistaken for
  // positions, scripts/wheat_regions.py): an id missing from a loaded table has no usable interval
  if (id && c && !v) return <span className="text-wheat-300" aria-label="no physical interval">—</span>
  const to = `/expression?region=${encodeURIComponent(regionText(r))}&label=${encodeURIComponent(label)}${trait ? `&trait=${encodeURIComponent(trait)}` : ''}${candidate?.trim() ? `&cg=${encodeURIComponent(candidate.trim().slice(0, 600))}` : ''}`
  return (
    <span className="inline-flex items-center gap-1">
    <Link to={to} className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-wheat-200 px-1.5 py-0.5 text-xs text-wheat-700 hover:bg-wheat-100"
      title={`Ranked genes and expression in ${r.chr}:${(r.start / 1e6).toFixed(2)}–${(r.end / 1e6).toFixed(2)} Mb${v ? `: ${v[0]} genes, ${v[1]} expressed, ${v[2]} reported candidates` : ''}`}>
      <BarChart3 className="h-3 w-3" /> {v ? <>{v[0].toLocaleString()} genes{v[2] > 0 && <span className="text-amber-700"> · {v[2]} cand.</span>}</> : 'Genes'}
    </Link>
    <HeatmapButton label={label} chr={r.chr} start={r.start} end={r.end} />
    </span>
  )
}
