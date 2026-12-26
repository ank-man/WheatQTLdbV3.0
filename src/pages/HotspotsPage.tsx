import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ColumnDef } from '@tanstack/react-table'
import { BarChart3 } from 'lucide-react'
import PageHero from '../components/PageHero'
import DataTable from '../components/DataTable'
import AsyncBoundary from '../components/AsyncBoundary'
import GlossaryHeader from '../components/GlossaryHeader'
import { useCSV } from '../lib/useCSV'
import { CHROMOSOMES } from '../lib/expression'
import { HeatmapButton } from '../components/ExprProfile'
import PgddPromo from '../components/PgddPromo'
import { dataUrl } from '../lib/dataUrl'

type Hotspot = {
  hotspot_id: string; chromosome: string; start: string; end: string; size_mb: string
  n_genes: string; n_expressed: string; n_grain_pref: string; n_reported_candidates: string
  n_studies: string; peak_window_studies: string; min_q: string; n_records: string; n_traits: string
  n_categories: string; dominant_category: string; trait_categories: string; top_traits: string
  example_qtl: string; recurrent_candidate_genes: string; species: string
}
type Win = { chromosome: string; start: string; end: string; n_studies: string; n_records: string; n_traits: string; q: string; significant: string }
type Summary = {
  window_mb: number; n_windows: number; n_perm: number; fdr: number; threshold_studies: number | null
  records_placed: number; studies_placed: number; n_sig_windows: number; n_hotspots: number
  genome_fraction: number; fraction_records_in_hotspots: number; null_mean: number; null_p99: number
  by_subgenome: Record<string, number>
}

const HOT = '#c2410c'
const SUB: Record<string, string> = { A: '#2a78d6', B: '#1baf7a', D: '#eb6834' }
const mb = (v: string | number) => (Number(v) / 1e6).toFixed(0)
const clip = (n: number) => ({ getValue }: { getValue: () => unknown }) => {
  const s = String(getValue() ?? '')
  return <span title={s}>{s.length > n ? `${s.slice(0, n)}…` : s}</span>
}

const columns: ColumnDef<Hotspot, any>[] = [
  { accessorKey: 'hotspot_id', header: () => <GlossaryHeader label="Hotspot" term="hotspot" /> },
  { accessorKey: 'chromosome', header: () => <GlossaryHeader label="Chr" term="chromosome" /> },
  { id: 'region', header: 'Region (Mb, v1.0)', accessorFn: (r) => `${mb(r.start)}–${mb(r.end)}` },
  {
    id: 'genes', header: () => <span title="Genes in the hotspot (high-confidence, RefSeq v1.1) · grain-preferential · reported candidate genes. Opens the ranked list.">Genes · grain · cand.</span>,
    accessorFn: (r) => Number(r.n_genes),
    cell: ({ row }) => {
      const h = row.original
      const to = `/expression?region=${encodeURIComponent(`${h.chromosome}:${h.start}-${h.end}`)}&label=${encodeURIComponent(`hotspot ${h.hotspot_id}`)}&trait=${encodeURIComponent(h.dominant_category)}`
      return (
        <span className="inline-flex items-center gap-1">
        <Link to={to} className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-wheat-200 px-1.5 py-0.5 text-xs text-wheat-700 hover:bg-wheat-100">
          <BarChart3 className="h-3 w-3" /> {Number(h.n_genes).toLocaleString()} · {h.n_grain_pref} · <span className="text-amber-700">{h.n_reported_candidates}</span>
        </Link>
        <HeatmapButton label={`hotspot ${h.hotspot_id}`} chr={h.chromosome} start={Number(h.start)} end={Number(h.end)} />
        </span>
      )
    },
  },
  { accessorKey: 'n_studies', header: () => <span title="Independent studies with a QTL/MTA inside the hotspot">Studies</span>, accessorFn: (r) => Number(r.n_studies) },
  { accessorKey: 'peak_window_studies', header: () => <span title="Most studies in a single 2-Mb window of the hotspot">Peak / 2 Mb</span>, accessorFn: (r) => Number(r.peak_window_studies) },
  { accessorKey: 'n_records', header: 'Records', accessorFn: (r) => Number(r.n_records) },
  { accessorKey: 'n_traits', header: 'Traits', accessorFn: (r) => Number(r.n_traits) },
  { accessorKey: 'dominant_category', header: 'Main category' },
  { accessorKey: 'trait_categories', header: () => <span title="Trait categories, counted once per study">Categories (studies)</span>, cell: clip(160) },
  { accessorKey: 'top_traits', header: 'Top traits (studies)', cell: clip(160) },
  { accessorKey: 'example_qtl', header: 'Example QTL', cell: clip(120) },
  { accessorKey: 'recurrent_candidate_genes', header: () => <GlossaryHeader label="Recurrent cand. genes" term="candidate_gene" />, cell: clip(120) },
  { accessorKey: 'min_q', header: () => <span title="Lowest Benjamini-Hochberg q of the hotspot's windows">Min q</span>, accessorFn: (r) => Number(r.min_q), cell: ({ getValue }) => Number(getValue()).toExponential(1) },
]

/** Study support along one chromosome: one bar per 2-Mb window, hotspot windows in orange. */
function WindowProfile({ wins, chr, thr }: { wins: Win[]; chr: string; thr: number | null }) {
  const rows = wins.filter((w) => w.chromosome === chr)
  const W = 900, H = 180, P = { l: 36, r: 8, t: 10, b: 28 }
  const maxX = rows.length ? Number(rows[rows.length - 1].end) : 1
  const maxY = Math.max(4, ...rows.map((w) => Number(w.n_studies)))
  const x = (v: number) => P.l + (v / maxX) * (W - P.l - P.r)
  const y = (v: number) => H - P.b - (v / maxY) * (H - P.t - P.b)
  const ticks = Array.from({ length: Math.floor(maxX / 100e6) + 1 }, (_, i) => i * 100e6)
  const [hover, setHover] = useState<Win | null>(null)
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Studies per 2-Mb window on chromosome ${chr}`}>
        {[0, Math.round(maxY / 2), maxY].map((v) => (
          <g key={v}><line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="#e7e2d6" /><text x={P.l - 6} y={y(v) + 3} fontSize="10" textAnchor="end" fill="#6b6356">{v}</text></g>
        ))}
        {rows.map((w) => {
          const s = w.significant === 'True'
          return (
            <rect key={w.start} x={x(Number(w.start))} width={Math.max(1, x(Number(w.end)) - x(Number(w.start)) - 0.5)}
              y={y(Number(w.n_studies))} height={y(0) - y(Number(w.n_studies))}
              fill={s ? HOT : SUB[chr[1]]} opacity={s ? 1 : 0.55} onMouseEnter={() => setHover(w)} onMouseLeave={() => setHover(null)} />
          )
        })}
        {thr != null && <g><line x1={P.l} x2={W - P.r} y1={y(thr)} y2={y(thr)} stroke={HOT} strokeDasharray="4 3" /><text x={W - P.r} y={y(thr) - 3} fontSize="10" textAnchor="end" fill={HOT}>significance threshold: {thr} studies</text></g>}
        {ticks.map((t) => <text key={t} x={x(t)} y={H - 10} fontSize="10" textAnchor="middle" fill="#6b6356">{t / 1e6}</text>)}
        <text x={W - P.r} y={H - 0} fontSize="10" textAnchor="end" fill="#6b6356">Mb (RefSeq v1.0)</text>
      </svg>
      {hover && (
        <div className="pointer-events-none absolute right-2 top-0 rounded border border-wheat-200 bg-white px-2 py-1 text-xs shadow">
          {chr}:{mb(hover.start)}–{mb(hover.end)} Mb · {hover.n_studies} studies · {hover.n_records} records · {hover.n_traits} traits · q = {Number(hover.q).toExponential(1)}
        </div>
      )}
    </div>
  )
}

/** All 21 chromosomes to scale, hotspots marked: click one to see its profile. */
function HotspotKaryotype({ hs, wins, chr, onPick }: { hs: Hotspot[]; wins: Win[]; chr: string; onPick: (c: string) => void }) {
  const len = useMemo(() => {
    const m: Record<string, number> = {}
    for (const w of wins) m[w.chromosome] = Math.max(m[w.chromosome] ?? 0, Number(w.end))
    return m
  }, [wins])
  const maxL = Math.max(1, ...Object.values(len))
  const W = 900, row = 15, H = CHROMOSOMES.length * row + 6, L = 30
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Hotspots on the 21 wheat chromosomes">
      {CHROMOSOMES.map((c, i) => {
        const yy = 3 + i * row, w = ((len[c] ?? 0) / maxL) * (W - L - 10)
        return (
          <g key={c} onClick={() => onPick(c)} className="cursor-pointer">
            <text x={L - 6} y={yy + 10} fontSize="10" textAnchor="end" fontWeight={c === chr ? 700 : 400} fill="#3b352c">{c}</text>
            <rect x={L} y={yy + 3} width={w} height={8} rx={4} fill={SUB[c[1]]} opacity={c === chr ? 0.45 : 0.22} />
            {hs.filter((h) => h.chromosome === c).map((h) => (
              <rect key={h.hotspot_id} x={L + (Number(h.start) / maxL) * (W - L - 10)} y={yy + 1}
                width={Math.max(3, ((Number(h.end) - Number(h.start)) / maxL) * (W - L - 10))} height={12} fill={HOT}>
                <title>{`${h.hotspot_id} ${c}:${mb(h.start)}–${mb(h.end)} Mb · ${h.n_studies} studies · ${h.dominant_category}`}</title>
              </rect>
            ))}
          </g>
        )
      })}
    </svg>
  )
}

export default function HotspotsPage() {
  const hs = useCSV<Hotspot>('hotspots.csv')
  const win = useCSV<Win>('hotspot_windows.csv')
  const [s, setS] = useState<Summary | null>(null)
  useEffect(() => { fetch(dataUrl(`hotspots_summary.json`)).then((r) => r.json()).then(setS).catch(() => {}) }, [])
  const [chr, setChr] = useState(() => new URLSearchParams(window.location.search).get('chr') || '6A')
  const onChr = hs.data.filter((h) => h.chromosome === chr)
  return (
    <div>
      <PageHero eyebrow="Analysis" title="QTL hotspots" variant="side"
        subtitle="Regions of the wheat genome where more independent studies map QTL than chance would give: candidates for loci that control several traits or that recur across populations and environments." />
      <AsyncBoundary loading={hs.loading || win.loading} error={hs.error || win.error}>
        <div className="space-y-6">
          {s && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [s.n_hotspots, 'hotspots', `${s.by_subgenome.A} on A, ${s.by_subgenome.B} on B, ${s.by_subgenome.D} on D`],
                [s.n_sig_windows, 'significant 2-Mb windows', `${(s.genome_fraction * 100).toFixed(1)}% of the genome`],
                [`${s.threshold_studies ?? '–'}+`, 'studies per window', `needed for q < ${s.fdr}; chance gives ${s.null_mean.toFixed(1)} on average`],
                [`${(s.fraction_records_in_hotspots * 100).toFixed(0)}%`, 'of placed records', `in hotspots (${s.records_placed.toLocaleString()} records, ${s.studies_placed} studies placed)`],
              ].map(([v, l, d]) => (
                <div key={String(l)} className="rounded-lg border border-wheat-200 bg-white p-3">
                  <div className="text-2xl font-semibold text-wheat-900">{v}</div>
                  <div className="text-sm text-wheat-700">{l}</div>
                  <div className="mt-1 text-xs text-wheat-500">{d}</div>
                </div>
              ))}
            </div>
          )}
          <section className="card">
            <h2 className="mb-1 font-semibold text-wheat-900">Hotspots on the 21 chromosomes</h2>
            <p className="mb-2 text-xs text-wheat-600">Drawn to scale on IWGSC RefSeq v1.0. Click a chromosome to see its study profile.</p>
            <HotspotKaryotype hs={hs.data} wins={win.data} chr={chr} onPick={setChr} />
          </section>
          <section className="card">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-wheat-900">Studies per 2-Mb window on</h2>
              <select className="rounded border border-wheat-300 px-2 py-1 text-sm" value={chr} onChange={(e) => setChr(e.target.value)}>
                {CHROMOSOMES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <span className="text-xs text-wheat-600">{onChr.length} hotspot{onChr.length === 1 ? '' : 's'}: {onChr.map((h) => `${h.hotspot_id} (${mb(h.start)}–${mb(h.end)} Mb)`).join(', ') || 'none'}</span>
            </div>
            <WindowProfile wins={win.data} chr={chr} thr={s?.threshold_studies ?? null} />
          </section>
          <DataTable data={hs.data} columns={columns} filename="wheatqtldb_hotspots.csv" />
          <PgddPromo context="Is a hotspot conserved in the A-genome donor or in durum wheat?" />
          <section className="rounded-lg border border-wheat-200 bg-wheat-50 p-4 text-sm text-wheat-800">
            <h2 className="mb-1 font-semibold text-wheat-900">How hotspots are found</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Every QTL/MTA with a physical interval up to 20 Mb is placed at its midpoint on RefSeq v1.0; records given only in cM are not placed. Where one study's numbers are mostly in the first 12 Mb of the chromosomes they are marker IDs (e.g. DArTseq clone numbers), not positions, and are left out.</li>
              <li>A study counts once per 2-Mb window, however many records or environments it reports there, so one large study cannot make a hotspot by itself.</li>
              <li>Null model: each study keeps its number of occupied windows, placed at random across the genome ({s?.n_perm ?? 1000} permutations). Window p-values are corrected with Benjamini-Hochberg; windows with q &lt; {s?.fdr ?? 0.01} are significant, and adjacent ones merge into a hotspot.</li>
              <li>Positions are taken as reported. A study that used RefSeq v2.1 or another assembly is placed as if on v1.0, so its loci can be shifted by a few Mb. Drought records are the largest share of the data, so drought often leads the category list.</li>
              <li>Same method as CottonQTLome. The genes column opens the ranked genes of the hotspot with expression and annotation evidence.</li>
            </ul>
          </section>
        </div>
      </AsyncBoundary>
    </div>
  )
}
