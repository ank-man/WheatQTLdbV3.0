import { useMemo, useState } from 'react'
import PgddGeneBadge from './PgddGeneBadge'
import { openGene } from './ExprProfile'
import { Download, ExternalLink } from 'lucide-react'
import { downloadCSV } from '../lib/csv'
import { CandidateEntry, ExprMeta, GeneExpr } from '../lib/expression'
import { ensemblGeneUrl } from '../lib/externalLinks'

type Show = 'expressed' | 'grain' | 'candidate' | 'all'
type Sort = 'position' | 'group' | 'peak'
type Scale = 'gene' | 'absolute'
const MAX_ROWS = 400
// One hue, light to dark, so the colour reads as "more expression" in print and for colour-blind readers.
const cell = (level: number) => `rgba(21, 128, 61, ${(0.04 + 0.96 * level).toFixed(3)})`

/**
 * Genes x 32 tissues heatmap of log2(TPM + 1). Colour is relative to each
 * gene's own maximum by default (to read where a gene is expressed), or on one
 * scale for all genes (to compare levels). Hover a cell for the TPM value.
 */
export default function ExpressionHeatmap({ genes, meta, filename, notes, candidates, initialShow = 'expressed' }: {
  genes: GeneExpr[]; meta: ExprMeta; filename: string; notes?: Record<string, string>
  /** Reported candidate genes of WheatQTLdb, by gene id, to mark in the map. */
  candidates?: Record<string, CandidateEntry[]>; initialShow?: Show
}) {
  const [show, setShow] = useState<Show>(initialShow)
  const cand = (id: string) => candidates?.[id]
  const [sort, setSort] = useState<Sort>('position')
  const [group, setGroup] = useState('grain')
  const [scale, setScale] = useState<Scale>('gene')
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null)

  const groupMean = (g: GeneExpr, name: string) => {
    let s = 0, n = 0
    meta.tissue_group.forEach((k, i) => { if (k === name) { s += g.tpm[i]; n++ } })
    return n ? s / n : 0
  }

  const shown = useMemo(() => {
    let x = genes.filter((g) => (show === 'all' ? true : show === 'grain' ? g.grainPref
      : show === 'candidate' ? !!cand(g.id) : g.peak !== null))
    if (sort === 'group') x = [...x].sort((a, b) => groupMean(b, group) - groupMean(a, group))
    else if (sort === 'peak') x = [...x].sort((a, b) =>
      (a.peak ? meta.groups.indexOf(a.peak) : 99) - (b.peak ? meta.groups.indexOf(b.peak) : 99) || b.max - a.max)
    else x = [...x].sort((a, b) => a.start - b.start)
    return x
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genes, show, sort, group, meta, candidates])

  const globalMax = useMemo(() => Math.max(1, ...shown.map((g) => g.max)), [shown])
  const level = (g: GeneExpr, v: number) => {
    const top = scale === 'gene' ? g.max : globalMax
    return top <= 0 ? 0 : Math.log2(v + 1) / Math.log2(top + 1)
  }
  const nExpr = genes.filter((g) => g.peak !== null).length
  const nGrain = genes.filter((g) => g.grainPref).length
  const nCand = candidates ? genes.filter((g) => cand(g.id)).length : 0
  const candText = (es: CandidateEntry[]) => es.map((e) => `${e[0]}${e[1] ? ` (${e[1]})` : ''}${e[5] ? ' [v1.0 id]' : ''}: ${e[2]}`).join('\n')

  const csv = () => downloadCSV(filename, shown.map((g) => {
    const o: Record<string, unknown> = { gene_id: g.id, chromosome: g.chr, start: g.start, end: g.end, strand: g.strand }
    meta.tissues.forEach((t, i) => { o[`tpm_${t.replace(/[^a-z0-9]+/gi, '_')}`] = g.tpm[i] })
    o.max_tpm = g.max; o.peak_group = g.peak ?? ''; o.tau = g.tau ?? ''; o.grain_preferential = g.grainPref ? 1 : 0
    if (notes?.[g.id]) o.note = notes[g.id]
    const c = cand(g.id)
    if (candidates) o.reported_candidate_for = c ? c.map((e) => `${e[0]}${e[1] ? ` (${e[1]})` : ''} - ${e[2]}`).join(' | ') : ''
    return o
  }))

  const groupSpans = meta.groups.map((name) => ({ name, n: meta.tissue_group.filter((k) => k === name).length }))

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-wheat-700 tabular-nums">
          {genes.length.toLocaleString()} genes · {nExpr.toLocaleString()} expressed (≥ 1 TPM) · {nGrain.toLocaleString()} grain-preferential
          {candidates && <> · <strong className="text-wheat-900">{nCand.toLocaleString()}</strong> reported as candidate genes</>}
        </span>
        <span className="flex-1" />
        <label className="flex items-center gap-1 whitespace-nowrap">Show
          <select className="input w-auto py-1" value={show} onChange={(e) => setShow(e.target.value as Show)}>
            <option value="expressed">expressed genes</option>
            <option value="grain">grain-preferential</option>
            {candidates && <option value="candidate">reported candidate genes</option>}
            <option value="all">all genes</option>
          </select>
        </label>
        <label className="flex items-center gap-1 whitespace-nowrap">Sort
          <select className="input w-auto py-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="position">by position</option>
            <option value="group">by TPM in a tissue group</option>
            <option value="peak">by peak tissue group</option>
          </select>
        </label>
        {sort === 'group' && (
          <select className="input w-auto py-1" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Tissue group">
            {meta.groups.map((g) => <option key={g}>{g}</option>)}
          </select>
        )}
        <label className="flex items-center gap-1 whitespace-nowrap">Colour
          <select className="input w-auto py-1" value={scale} onChange={(e) => setScale(e.target.value as Scale)}>
            <option value="gene">relative to each gene's maximum</option>
            <option value="absolute">one scale for all genes</option>
          </select>
        </label>
        <button className="btn" onClick={csv} disabled={!shown.length}><Download className="h-4 w-4" />CSV</button>
      </div>

      {shown.length === 0 ? (
        <p className="rounded border border-wheat-200 p-4 text-sm text-wheat-600">No gene matches. Choose “all genes”.</p>
      ) : (
        <div className="max-h-[70vh] overflow-auto rounded border border-wheat-200" onMouseLeave={() => setHover(null)}>
          <table className="border-separate text-xs" style={{ borderSpacing: 1 }}>
            <thead className="sticky top-0 z-10 bg-white">
              <tr>
                <th className="sticky left-0 z-20 bg-white" />
                {groupSpans.map(({ name, n }) => (
                  <th key={name} colSpan={n} className="border-b border-wheat-300 px-1 pt-1 text-center font-semibold capitalize text-wheat-800">{name}</th>
                ))}
                <th />
              </tr>
              <tr>
                <th className="sticky left-0 z-20 bg-white pb-1 pl-2 pr-2 text-left font-medium text-wheat-600">Gene</th>
                {meta.tissues.map((t, i) => (
                  <th key={t} className="h-28 w-6 min-w-6 align-bottom font-normal text-wheat-600" title={`${t}: mean of ${meta.samples_per_tissue[i]} samples`}>
                    <span className="inline-block whitespace-nowrap" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>{t}</span>
                  </th>
                ))}
                <th className="pl-2 text-left align-bottom font-medium text-wheat-600">Max TPM · peak · position</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, MAX_ROWS).map((g) => {
                const url = ensemblGeneUrl(g.id)
                return (
                  <tr key={g.id}>
                    <td className="sticky left-0 bg-white pl-2 pr-2 font-mono whitespace-nowrap">
                      <button type="button" className="underline decoration-wheat-300 hover:decoration-wheat-800" onClick={() => openGene(g.id)} title="Gene card: annotation and expression in 32 tissues">{g.id}</button>
                      {url && <a className="ml-1 inline-flex align-middle text-wheat-400 hover:text-wheat-800" href={url} target="_blank" rel="noreferrer" title="Open in Ensembl Plants"><ExternalLink className="h-3 w-3" /></a>}
                      <PgddGeneBadge id={g.id} />
                    </td>
                    {g.tpm.map((v, i) => (
                      <td key={i} className="h-4 w-6 min-w-6 p-0"
                        onMouseMove={(ev) => setHover({ x: ev.clientX, y: ev.clientY, text: `${g.id} · ${meta.tissues[i]}: ${v} TPM` })}
                        aria-label={`${meta.tissues[i]} ${v} TPM`}>
                        <span className="block h-4 w-full rounded-[2px]" style={{ background: cell(level(g, v)) }} />
                      </td>
                    ))}
                    <td className="whitespace-nowrap pl-2 text-wheat-700 tabular-nums">
                      {g.max.toLocaleString()} · <span className="text-wheat-900">{g.peak ?? 'not expressed'}</span>
                      {g.grainPref && <span className="ml-1 rounded bg-green-100 px-1 text-green-800">grain-pref.</span>}
                      <span className="ml-2 text-wheat-500">{g.chr}:{(g.start / 1e6).toFixed(2)} Mb</span>
                      {cand(g.id) && (
                        <span className="ml-2 cursor-help rounded border border-amber-300 bg-amber-50 px-1 text-amber-900" title={candText(cand(g.id)!)}>
                          candidate: {Array.from(new Set(cand(g.id)!.map((e) => e[0]))).join('; ')}
                        </span>
                      )}
                      {notes?.[g.id] && <span className="ml-2 text-amber-700">{notes[g.id]}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {shown.length > MAX_ROWS && <p className="p-2 text-xs text-wheat-600">First {MAX_ROWS} of {shown.length.toLocaleString()} genes shown; the CSV has all.</p>}
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-wheat-600">
        <span className="flex items-center gap-1.5">
          {scale === 'gene' ? '0' : '0 TPM'}
          <span className="inline-block h-2.5 w-28 rounded-sm" style={{ background: `linear-gradient(to right, ${cell(0)}, ${cell(1)})` }} />
          {scale === 'gene' ? "gene's maximum" : `${Math.round(globalMax).toLocaleString()} TPM`} (log₂ TPM + 1)
        </span>
        <span>Grain-preferential: highest mean TPM in grain and at least twice every other tissue group.</span>
      </div>
      {hover && (
        <div className="pointer-events-none fixed z-[60] rounded bg-wheat-900 px-2 py-1 text-xs text-white shadow" style={{ left: hover.x + 12, top: hover.y + 12 }}>
          {hover.text}
        </div>
      )}
    </div>
  )
}
