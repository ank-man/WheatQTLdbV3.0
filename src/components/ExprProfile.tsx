import PanGenePanel from './PanGenePanel'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Grid3x3, X } from 'lucide-react'
import { ExprMeta, GeneExpr, annotationOn, candidateIndex, CandidateEntry, exprMeta, findGenes, genesIn } from '../lib/expression'
import { Annotation } from '../lib/prioritize'
import { ensemblGeneUrl, ncbiSearchAllUrl } from '../lib/externalLinks'
import ExpressionHeatmap from './ExpressionHeatmap'
import PgddLinks from './PgddLinks'
import PgddSynteny from './PgddSynteny'

/** One colour per tissue group (root, stem, leaf, spike, grain), as in the heatmap. */
export const GROUP_COLOR: Record<string, string> = { root: '#8d6e4a', stem: '#6b8e23', leaf: '#2e8b57', spike: '#c28f1c', grain: '#c2410c' }
const SOURCE = 'cv. Azhurnaya developmental atlas, 209 RNA-seq samples (Ramírez-González et al. 2018, Science 361:eaar6089); TPM averaged over the replicates of each tissue.'

/**
 * Compact profile for gene lists: 32 cells, one per tissue, coloured by tissue group with opacity
 * log2(TPM+1) scaled to the gene's own maximum. Hover lists the values.
 */
export function ExprStrip({ g, meta, onClick }: { g: GeneExpr; meta: ExprMeta; onClick?: () => void }) {
  const top = Math.log2(g.max + 1) || 1
  const title = `${g.id}: highest ${g.peak ?? 'none (max < 1 TPM)'}\n` + meta.tissues.map((t, i) => `${t}: ${g.tpm[i]} TPM`).join('\n')
  const Tag = onClick ? 'button' : 'span'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} title={title} aria-label={`Expression profile of ${g.id}`}
      className={`inline-flex gap-px align-middle ${onClick ? 'cursor-pointer rounded p-0.5 hover:ring-1 hover:ring-wheat-400' : ''}`}>
      {g.tpm.map((v, i) => (
        <span key={i} className="inline-block h-3 w-1.5"
          style={{ background: GROUP_COLOR[meta.tissue_group[i]] ?? '#777', opacity: g.max < 1 ? 0.08 : 0.08 + 0.92 * (Math.log2(v + 1) / top) }} />
      ))}
    </Tag>
  )
}

/** One gene's TPM in the 32 tissues, grouped, with peak group, tissue specificity and grain preference. */
export function GeneProfilePanel({ g, meta }: { g: GeneExpr; meta: ExprMeta }) {
  const max = Math.max(1, g.max)
  return (
    <div>
      <p className="mb-2 text-sm text-wheat-700">
        {g.peak ? <>Highest in <b>{g.peak}</b> · tissue specificity τ = {g.tau?.toFixed(2)} (0 = even, 1 = one tissue only){g.grainPref && <> · <b className="text-[#c2410c]">grain-preferential</b></>}</>
          : 'Not expressed (below 1 TPM in every tissue).'}
      </p>
      <div className="space-y-2">
        {meta.groups.map((grp) => (
          <div key={grp}>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: GROUP_COLOR[grp] }}>{grp}</div>
            <div className="grid grid-cols-[10rem_1fr_4rem] items-center gap-x-2 gap-y-0.5 text-xs">
              {meta.tissues.map((t, i) => meta.tissue_group[i] !== grp ? null : (
                <div key={t} className="contents">
                  <span className="truncate text-wheat-700" title={`${t} (${meta.samples_per_tissue[i]} samples)`}>{t}</span>
                  <span className="h-3 rounded-sm bg-wheat-100">
                    <span className="block h-3 rounded-sm" style={{ width: `${(g.tpm[i] / max) * 100}%`, background: GROUP_COLOR[grp] }} />
                  </span>
                  <span className="text-right tabular-nums text-wheat-600">{g.tpm[i].toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-wheat-500">{SOURCE}</p>
    </div>
  )
}

// ---- one dialog host for the whole site, opened from any table -------------------------------------
type Target = { kind: 'gene'; id: string } | { kind: 'region'; label: string; chr: string; start: number; end: number }
let push: ((t: Target | null) => void) | null = null
export const openGene = (id: string) => push?.({ kind: 'gene', id })
export const openRegionHeatmap = (label: string, chr: string, start: number, end: number) => push?.({ kind: 'region', label, chr, start, end })

function GeneCard({ id }: { id: string }) {
  const [s, setS] = useState<{ g: GeneExpr | null; note?: string; meta: ExprMeta; a?: Annotation; c?: CandidateEntry[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([findGenes([id]), exprMeta(), candidateIndex()]).then(async ([[h], meta, ci]) => {
      const a = h.gene ? (await annotationOn(h.gene.chr)).get(h.gene.id) : undefined
      if (live) setS({ g: h.gene, note: h.note, meta, a, c: h.gene ? ci.genes[h.gene.id] : undefined })
    }).catch((e) => live && setErr(String(e)))
    return () => { live = false }
  }, [id])
  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!s) return <p className="text-sm text-wheat-600">Loading…</p>
  if (!s.g) return <p className="text-sm text-wheat-700">{id}: {s.note}</p>
  const g = s.g, url = ensemblGeneUrl(g.id)
  return (
    <div>
      <h3 className="font-mono text-lg font-semibold text-wheat-900">{g.id}</h3>
      <p className="text-xs text-wheat-600">{g.chr}:{g.start.toLocaleString()}–{g.end.toLocaleString()} ({g.strand}) · RefSeq v1.0{s.note && <> · {s.note}</>}</p>
      {s.a && (
        <p className="mt-1 text-sm text-wheat-800">
          {s.a.name}{s.a.symbol && <> (<i>{s.a.symbol}</i>)</>}{s.a.domains && <span className="text-wheat-600"> · {s.a.domains}</span>}
        </p>
      )}
      {s.c && <p className="mt-1 text-sm text-amber-800">Reported candidate: {Array.from(new Set(s.c.map((e) => `${e[0]} (${e[1] || 'QTL'})`))).slice(0, 4).join('; ')}</p>}
      <div className="my-2 flex flex-wrap gap-2 text-xs">
        {url && <a className="btn px-2 py-1 text-xs" href={url} target="_blank" rel="noreferrer">Ensembl Plants <ExternalLink className="h-3 w-3" /></a>}
        {s.a?.acc && <a className="btn px-2 py-1 text-xs" href={`https://www.uniprot.org/uniprotkb/${s.a.acc}/entry`} target="_blank" rel="noreferrer">UniProt <ExternalLink className="h-3 w-3" /></a>}
        <a className="btn px-2 py-1 text-xs" href={ncbiSearchAllUrl(s.a?.symbol || g.id)} target="_blank" rel="noreferrer">NCBI <ExternalLink className="h-3 w-3" /></a>
        <Link className="btn px-2 py-1 text-xs" to={`/expression?region=${encodeURIComponent(`${g.chr}:${Math.max(0, g.start - 1e6)}-${g.end + 1e6}`)}&label=${encodeURIComponent(`±1 Mb of ${g.id}`)}`} onClick={() => push?.(null)}>Neighbouring genes</Link>
      </div>
      <div className="mb-3"><PgddLinks gene={g.id} compact /></div>
      <GeneProfilePanel g={g} meta={s.meta} />
      <div className="mt-4"><PanGenePanel gene={g.id} /></div>
      <div className="mt-4"><PgddSynteny gene={g.id} /></div>
    </div>
  )
}

function RegionHeatmap({ t }: { t: Extract<Target, { kind: 'region' }> }) {
  const [s, setS] = useState<{ genes: GeneExpr[]; meta: ExprMeta; c: Record<string, CandidateEntry[]> } | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([genesIn(t.chr, t.start, t.end), exprMeta(), candidateIndex()]).then(([genes, meta, ci]) => live && setS({ genes, meta, c: ci.genes }))
    return () => { live = false }
  }, [t])
  return (
    <div>
      <h3 className="text-lg font-semibold text-wheat-900">{t.label}</h3>
      <p className="mb-2 text-xs text-wheat-600">{t.chr}:{(t.start / 1e6).toFixed(2)}–{(t.end / 1e6).toFixed(2)} Mb (RefSeq v1.0){s && <> · {s.genes.length} genes</>} ·{' '}
        <Link className="underline" onClick={() => push?.(null)} to={`/expression?region=${encodeURIComponent(`${t.chr}:${t.start}-${t.end}`)}&label=${encodeURIComponent(t.label)}`}>ranked list with annotation</Link></p>
      {s ? <ExpressionHeatmap genes={s.genes} meta={s.meta} candidates={s.c} filename={`${t.label.replace(/\W+/g, '_')}_expression.csv`} />
        : <p className="text-sm text-wheat-600">Loading…</p>}
    </div>
  )
}

export function ExprDialogHost() {
  const [t, setT] = useState<Target | null>(null)
  useEffect(() => { push = setT; return () => { push = null } }, [])
  useEffect(() => {
    if (!t) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setT(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [t])
  if (!t) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={() => setT(null)} role="dialog" aria-modal="true">
      <div className={`relative mt-10 w-full rounded-lg bg-white p-5 shadow-xl ${t.kind === 'gene' ? 'max-w-2xl' : 'max-w-6xl'}`} onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 text-wheat-500 hover:text-wheat-900" onClick={() => setT(null)} aria-label="Close"><X className="h-5 w-5" /></button>
        {t.kind === 'gene' ? <GeneCard id={t.id} /> : <RegionHeatmap t={t} />}
      </div>
    </div>
  )
}

/** Small grid button that opens the heatmap of an interval's genes in the dialog. */
export function HeatmapButton({ label, chr, start, end }: { label: string; chr: string; start: number; end: number }) {
  return (
    <button type="button" className="rounded border border-wheat-300 p-0.5 text-wheat-600 hover:border-wheat-700 hover:text-wheat-900"
      title="Tissue-expression heatmap of the genes in this interval" aria-label={`Expression heatmap for ${label}`}
      onClick={(e) => { e.stopPropagation(); openRegionHeatmap(label, chr, start, end) }}>
      <Grid3x3 className="h-3.5 w-3.5" />
    </button>
  )
}

/** Profile strip for a gene id (loads its chromosome file on first use); click opens the gene card. */
export function GeneStrip({ id }: { id: string }) {
  const [s, setS] = useState<{ g: GeneExpr | null; meta: ExprMeta } | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([findGenes([id]), exprMeta()]).then(([[h], meta]) => live && setS({ g: h.gene, meta })).catch(() => {})
    return () => { live = false }
  }, [id])
  if (!s) return <span className="inline-block h-3 w-12 animate-pulse rounded bg-wheat-100 align-middle" />
  if (!s.g) return <span className="text-[10px] text-wheat-400" title="Not a high-confidence RefSeq v1.1 gene">no data</span>
  return <ExprStrip g={s.g} meta={s.meta} onClick={() => openGene(id)} />
}
