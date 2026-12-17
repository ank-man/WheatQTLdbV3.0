import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Flame, MapPin } from 'lucide-react'
import { Region, genesIn } from '../lib/expression'
import { useCSV } from '../lib/useCSV'
import { GeneStrip, HeatmapButton, openGene } from './ExprProfile'
import PgddLinks from './PgddLinks'

type Hotspot = { hotspot_id: string; chromosome: string; start: string; end: string; n_studies: string; dominant_category: string }

/**
 * Summary above the search results for a region or gene query: what is there (genes, hotspots) and where to
 * go next (gene card, heatmap, ranked genes), so a locus search answers more than "which QTL overlap".
 */
export default function LocusPanel({ locus, query, nQtl, nMeta }: {
  locus: { region: Region; gene?: string; found?: boolean } | null; query: string; nQtl: number; nMeta: number
}) {
  const hs = useCSV<Hotspot>('hotspots.csv')
  const [nGenes, setNGenes] = useState<number | null>(null)
  const r = locus?.region
  useEffect(() => {
    let live = true
    if (r && !locus?.gene) genesIn(r.chr, r.start, r.end).then((g) => live && setNGenes(g.length)).catch(() => {})
    return () => { live = false }
  }, [r?.chr, r?.start, r?.end, locus?.gene])
  if (!locus || !r) return <div className="card mb-4 text-sm text-wheat-600">Locating {query}…</div>
  if (locus.gene && locus.found === false) {
    return <div className="card mb-4 text-sm text-wheat-700"><strong>{locus.gene}</strong> is not a high-confidence gene of RefSeq v1.1, so its position is unknown; records that name it are listed below.</div>
  }
  const hits = hs.data.filter((h) => h.chromosome === r.chr && Number(h.start) < r.end && Number(h.end) > r.start)
  const mb = (v: number) => (v / 1e6).toFixed(2)
  const wide = { chr: r.chr, start: Math.max(0, r.start - 1e6), end: r.end + 1e6 }
  return (
    <div className="card mb-4 space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <MapPin className="h-4 w-4 text-wheat-600" />
        {locus.gene ? (
          <>
            <button type="button" className="font-mono font-semibold underline decoration-wheat-300" onClick={() => openGene(locus.gene!)}>{locus.gene}</button>
            <span className="text-wheat-600">{r.chr}:{r.start.toLocaleString()}–{r.end.toLocaleString()} (RefSeq v1.0)</span>
            <GeneStrip id={locus.gene} />
            <button type="button" className="btn px-2 py-1 text-xs" onClick={() => openGene(locus.gene!)}>Gene card</button>
          </>
        ) : (
          <>
            <strong className="text-wheat-900">{r.chr}:{mb(r.start)}–{mb(r.end)} Mb</strong>
            <span className="text-wheat-600">(RefSeq v1.0{nGenes != null && <> · {nGenes.toLocaleString()} high-confidence genes</>})</span>
          </>
        )}
        <span className="inline-flex items-center gap-1">
          <Link className="btn px-2 py-1 text-xs" to={`/expression?region=${encodeURIComponent(`${(locus.gene ? wide : r).chr}:${(locus.gene ? wide : r).start}-${(locus.gene ? wide : r).end}`)}&label=${encodeURIComponent(locus.gene ? `±1 Mb of ${locus.gene}` : query)}`}>
            <BarChart3 className="h-3 w-3" /> Ranked genes{locus.gene ? ' (±1 Mb)' : ''}
          </Link>
          <HeatmapButton label={locus.gene ? `±1 Mb of ${locus.gene}` : query} chr={r.chr} start={(locus.gene ? wide : r).start} end={(locus.gene ? wide : r).end} />
        </span>
      </div>
      <div className="text-wheat-700">
        {locus.gene ? 'Inside the physical interval of' : 'Overlapping this region:'} <strong>{nQtl.toLocaleString()}</strong> QTL/MTA and <strong>{nMeta.toLocaleString()}</strong> MetaQTL
        {locus.gene && ' (plus records that name it as their candidate gene)'}.
        {' '}Only records with a physical position are matched; those mapped in cM are not.
      </div>
      <PgddLinks gene={locus.gene} compact />
      {hits.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-wheat-800">
          <Flame className="h-4 w-4 text-[#c2410c]" /> In {hits.length === 1 ? 'hotspot' : 'hotspots'}:
          {hits.map((h) => (
            <Link key={h.hotspot_id} to="/hotspots" className="rounded border border-orange-200 bg-orange-50 px-1.5 py-0.5 text-xs"
              title={`${h.chromosome}:${(Number(h.start) / 1e6).toFixed(0)}–${(Number(h.end) / 1e6).toFixed(0)} Mb`}>
              {h.hotspot_id} · {h.n_studies} studies · {h.dominant_category}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
