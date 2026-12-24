import { RefObject, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dataUrl } from '../lib/dataUrl'

type Chr = { length: number; genes: number[]; grain_pref: number[]; studies: Record<string, number[]>; records: Record<string, number[]> }
type Land = { bin_mb: number; categories: string[]; hotspots: [string, string, number, number][]; chromosomes: Record<string, Chr> }

const CHRS = Array.from({ length: 7 }, (_, i) => ['A', 'B', 'D'].map((g) => `${i + 1}${g}`)).flat()
// sequential ramp (light -> dark), one hue per track so the two never read as one scale
const ramp = (t: number, hue: 'qtl' | 'gene') => {
  const a = hue === 'qtl' ? [255, 247, 236] : [244, 247, 244]
  const b = hue === 'qtl' ? [179, 42, 10] : [22, 101, 52]
  const k = Math.max(0, Math.min(1, t))
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`
}

/**
 * Genome landscape: the 21 chromosomes in 10-Mb bins. Upper strip of each chromosome = independent studies
 * with a QTL in the bin (all traits or one category); lower strip = gene density, or grain-preferential genes.
 * Hotspots are marked above. Click a bin to search that region. Data: public/data/landscape.json
 * (scripts/build_hotspots.py), same placement rules as the hotspot analysis.
 */
export default function GenomeLandscape({ svgRef, genomeFilter = 'all', dark = false }: {
  svgRef?: RefObject<SVGSVGElement>; genomeFilter?: 'all' | 'A' | 'B' | 'D'; dark?: boolean
}) {
  const [land, setLand] = useState<Land | null>(null)
  const [cat, setCat] = useState('all')
  const [metric, setMetric] = useState<'studies' | 'records'>('studies')
  const [geneTrack, setGeneTrack] = useState<'genes' | 'grain_pref'>('genes')
  const [hover, setHover] = useState<{ x: number; y: number; html: string } | null>(null)
  const navigate = useNavigate()
  useEffect(() => { fetch(dataUrl(`landscape.json`)).then((r) => r.json()).then(setLand).catch(() => {}) }, [])

  const chrs = CHRS.filter((c) => genomeFilter === 'all' || c.endsWith(genomeFilter))
  const scale = useMemo(() => {
    if (!land) return { q: 1, g: 1 }
    let q = 1, g = 1
    for (const c of CHRS) {
      const d = land.chromosomes[c]
      q = Math.max(q, ...(d[metric][cat] ?? [0]))
      g = Math.max(g, ...d[geneTrack])
    }
    return { q, g }
  }, [land, cat, metric, geneTrack])
  if (!land) return <div className="card text-sm text-wheat-600">Loading the genome landscape…</div>

  const bin = land.bin_mb * 1e6
  const maxBins = Math.max(...CHRS.map((c) => land.chromosomes[c].genes.length))
  const L = 44, R = 16, T = 34, rowH = 26, W = 1180, cw = (W - L - R) / maxBins
  const H = T + chrs.length * rowH + 40
  const ink = dark ? '#e8e2d4' : '#3b352c', sub = dark ? '#a59c8a' : '#6b6356'
  // log scale for study/record counts: a few dense bins should not wash out the rest
  const tq = (v: number) => (v <= 0 ? 0 : Math.log1p(v) / Math.log1p(scale.q))
  const tg = (v: number) => v / scale.g
  const catLabel = cat === 'all' ? 'all traits' : cat

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <h3 className="mr-2 font-semibold text-wheat-900">Genome landscape</h3>
        <label className="flex items-center gap-1">QTL of
          <select className="input w-auto py-1" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="all">all traits</option>
            {land.categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1">counted as
          <select className="input w-auto py-1" value={metric} onChange={(e) => setMetric(e.target.value as 'studies' | 'records')}>
            <option value="studies">independent studies</option><option value="records">records</option>
          </select>
        </label>
        <label className="flex items-center gap-1">lower strip
          <select className="input w-auto py-1" value={geneTrack} onChange={(e) => setGeneTrack(e.target.value as 'genes' | 'grain_pref')}>
            <option value="genes">all genes</option><option value="grain_pref">grain-preferential genes</option>
          </select>
        </label>
      </div>
      <div className="relative overflow-x-auto">
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[900px]" role="img"
          aria-label={`QTL ${metric} per ${land.bin_mb}-Mb bin for ${catLabel}, with gene density`} style={{ background: dark ? '#1c1a17' : 'white' }}>
          <text x={L} y={14} fontSize="11" fill={ink} fontWeight={600}>{metric === 'studies' ? 'Independent studies' : 'Records'} with a QTL ({catLabel}) per {land.bin_mb} Mb · lower strip: {geneTrack === 'genes' ? 'genes' : 'grain-preferential genes'} · ▼ hotspot</text>
          {chrs.map((c, i) => {
            const d = land.chromosomes[c], y = T + i * rowH
            const q = d[metric][cat] ?? []
            return (
              <g key={c}>
                <text x={L - 8} y={y + 13} fontSize="11" textAnchor="end" fill={ink} fontWeight={600}>{c}</text>
                {d.genes.map((_, b) => {
                  const lo = b * bin, hi = Math.min(d.length, (b + 1) * bin)
                  const go = () => navigate(`/search?q=${encodeURIComponent(`${c}:${lo / 1e6}-${hi / 1e6} Mb`)}`)
                  const tip = (e: React.MouseEvent) => setHover({ x: e.clientX, y: e.clientY, html: `${c}:${lo / 1e6}–${(hi / 1e6).toFixed(0)} Mb · ${q[b] ?? 0} ${metric} (${catLabel}) · ${d.genes[b]} genes, ${d.grain_pref[b]} grain-preferential · click to search` })
                  return (
                    <g key={b} className="cursor-pointer" onClick={go} onMouseMove={tip} onMouseLeave={() => setHover(null)}>
                      <rect x={L + b * cw} y={y + 2} width={Math.max(1, cw * ((hi - lo) / bin) - 0.6)} height={13} fill={ramp(tq(q[b] ?? 0), 'qtl')} />
                      <rect x={L + b * cw} y={y + 16} width={Math.max(1, cw * ((hi - lo) / bin) - 0.6)} height={5} fill={ramp(tg(d[geneTrack][b]), 'gene')} />
                    </g>
                  )
                })}
                {land.hotspots.filter((h) => h[1] === c).map((h) => {
                  const x = L + ((h[2] + h[3]) / 2 / bin) * cw
                  return <path key={h[0]} d={`M${x - 3.5},${y - 3} L${x + 3.5},${y - 3} L${x},${y + 2} Z`} fill="#c2410c"><title>{`${h[0]} ${c}:${(h[2] / 1e6).toFixed(0)}–${(h[3] / 1e6).toFixed(0)} Mb`}</title></path>
                })}
              </g>
            )
          })}
          {Array.from({ length: Math.floor((maxBins * land.bin_mb) / 100) + 1 }, (_, k) => k * 100).map((mb) => (
            <text key={mb} x={L + (mb / land.bin_mb) * cw} y={H - 22} fontSize="10" textAnchor="middle" fill={sub}>{mb}</text>
          ))}
          <text x={W - R} y={H - 8} fontSize="10" textAnchor="end" fill={sub}>Mb on IWGSC RefSeq v1.0</text>
          {/* legends */}
          <g transform={`translate(${L},${H - 14})`}>
            {Array.from({ length: 8 }, (_, k) => <rect key={k} x={k * 14} y={0} width={14} height={8} fill={ramp(k / 7, 'qtl')} />)}
            <text x={118} y={8} fontSize="10" fill={sub}>0 → {scale.q} {metric} (log)</text>
            {Array.from({ length: 8 }, (_, k) => <rect key={k} x={260 + k * 14} y={0} width={14} height={8} fill={ramp(k / 7, 'gene')} />)}
            <text x={378} y={8} fontSize="10" fill={sub}>0 → {scale.g} {geneTrack === 'genes' ? 'genes' : 'grain-pref. genes'} per bin</text>
          </g>
        </svg>
        {hover && (
          <div className="pointer-events-none fixed z-50 rounded border border-wheat-200 bg-white px-2 py-1 text-xs text-wheat-800 shadow" style={{ left: hover.x + 12, top: hover.y + 12 }}>{hover.html}</div>
        )}
      </div>
      <p className="text-xs text-wheat-600">
        How to read it: dark orange bins hold QTL from many independent studies for the chosen trait; compare with the
        green strip to see whether QTL density simply follows gene density (gene-rich distal ends) or stands out from it.
        Hotspots (▼) are where the study count is significantly above chance. Click any bin to list its QTL, genes and synteny links.
        Records placed as for the hotspot analysis: physical intervals up to 20 Mb, at their midpoint; cM-only records are not shown.
      </p>
    </div>
  )
}
