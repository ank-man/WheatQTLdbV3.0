import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import PageHero from '../components/PageHero'
import ExpressionHeatmap from '../components/ExpressionHeatmap'
import GenePriorityTable from '../components/GenePriorityTable'
import PgddPromo from '../components/PgddPromo'
import { convertInterval, ensureChain, liftoverManifest } from '../lib/liftover'
import {
  CandidateIndex, ExprMeta, GeneExpr, MAX_REGION_BP, candidateGenes, candidateIndex, candidateTraits,
  exprMeta, findGenes, genesIn, parseRegion, regionText,
} from '../lib/expression'

const EXAMPLES: { label: string; params: Record<string, string> }[] = [
  { label: '1BS prolamin cluster (4.9–5.2 Mb)', params: { region: '1B:4900000-5200000', label: '1BS prolamin cluster' } },
  { label: 'Gene list', params: { genes: 'TraesCS1D02G001200, TraesCS1B02G010400, TraesCS6A02G049800' } },
  { label: '6A, 25–26 Mb', params: { region: '6A:25-26 Mb' } },
  { label: 'Candidate genes for quality traits', params: { candidates: 'Quality traits' } },
]

/**
 * Developmental expression of wheat genes: by gene id, or every gene in a
 * physical interval (from a QTL or MetaQTL row, or typed in).
 */
export default function ExpressionPage() {
  const [params, setParams] = useSearchParams()
  const region = params.get('region') ?? ''
  const geneParam = params.get('genes') ?? ''
  const label = params.get('label') ?? ''
  const candTrait = params.get('candidates') ?? ''
  const traitParam = params.get('trait') ?? ''
  const reportedCg = params.get('cg') ?? ''
  const asm = params.get('asm') ?? 'IWGSC RefSeq v1.0'
  const [asmOptions, setAsmOptions] = useState<string[]>([])
  const [converted, setConverted] = useState<string | null>(null)
  useEffect(() => {
    liftoverManifest().then((m) => setAsmOptions(m ? m.pairs.filter((p) => p.to === 'IWGSC RefSeq v1.0').map((p) => p.from) : []))
  }, [])
  const [view, setView] = useState<'ranked' | 'heatmap'>('ranked')
  const [cidx, setCidx] = useState<CandidateIndex | null>(null)
  const [text, setText] = useState(region || geneParam)
  const [meta, setMeta] = useState<ExprMeta | null>(null)
  const [genes, setGenes] = useState<GeneExpr[] | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [messages, setMessages] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    exprMeta().then(setMeta).catch((e) => setError(String(e)))
    candidateIndex().then(setCidx).catch(() => setCidx({ genes: {}, summary: {} }))
  }, [])
  useEffect(() => { setText(region || geneParam) }, [region, geneParam])

  useEffect(() => {
    let live = true
    setGenes(null); setMessages([]); setNotes({}); setError(null)
    if (!region && !geneParam && !candTrait) return
    setLoading(true)
    const run = async () => {
      if (candTrait) {
        const g = await candidateGenes(candTrait === 'all' ? undefined : candTrait)
        if (live) setGenes(g)
      } else if (region) {
        let r = parseRegion(region)
        if (!r) throw new Error(`"${region}" is not a region. Write it as 1A:100000000-105000000 or 1A:100-105 Mb.`)
        setConverted(null)
        if (asm !== 'IWGSC RefSeq v1.0') {
          if (!(await ensureChain(asm, 'IWGSC RefSeq v1.0'))) throw new Error(`No correspondence published for ${asm} → IWGSC RefSeq v1.0.`)
          const c = convertInterval(r.chr, r.start, r.end, asm, 'IWGSC RefSeq v1.0')
          if (!c.ok) throw new Error(`Could not convert the interval from ${asm}: ${c.reason}`)
          r = { chr: c.chromosome, start: c.start, end: c.end }
          if (live) setConverted(`${asm} ${region} → RefSeq v1.0 ${r.chr}:${r.start.toLocaleString()}-${r.end.toLocaleString()}${c.note ? ` (${c.note})` : ''}`)
        }
        if (r.end - r.start > MAX_REGION_BP) throw new Error(`The interval is ${((r.end - r.start) / 1e6).toFixed(1)} Mb. Intervals wider than ${MAX_REGION_BP / 1e6} Mb hold too many genes to point to candidates; narrow it down.`)
        const g = await genesIn(r.chr, r.start, r.end)
        if (live) setGenes(g)
      } else {
        const ids = geneParam.split(/[\s,;]+/).filter(Boolean).slice(0, 500)
        const hits = await findGenes(ids)
        if (!live) return
        const found = hits.filter((h) => h.gene).map((h) => h.gene as GeneExpr)
        const n: Record<string, string> = {}
        hits.forEach((h) => { if (h.gene && h.note) n[h.gene.id] = h.note })
        setNotes(n)
        setMessages(hits.filter((h) => !h.gene).map((h) => `${h.query}: ${h.note}`))
        setGenes(Array.from(new Map(found.map((g) => [g.id, g])).values()))
      }
    }
    run().catch((e) => live && setError(e.message ?? String(e))).finally(() => live && setLoading(false))
    return () => { live = false }
  }, [region, geneParam, candTrait, asm])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    setParams(parseRegion(t) ? { region: t } : { genes: t })
  }

  const r = region ? parseRegion(region) : null

  return (
    <div>
      <PageHero
        eyebrow="Data"
        title="Gene expression"
        subtitle="Where and how strongly wheat genes are expressed across development: 32 tissues from root to grain. Look up genes by ID, or list every gene inside a QTL or MetaQTL interval."
        variant="side"
      />

      <form onSubmit={submit} className="card mb-4">
        <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-wheat-600" htmlFor="expr-q">Gene IDs or physical region</label>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-wheat-500" />
            <input id="expr-q" className="input pl-8" value={text} onChange={(e) => setText(e.target.value)}
              placeholder="TraesCS5A02G391700, TraesCS4B02G043100 …  or  5A:585-590 Mb" />
          </div>
          <button className="btn" type="submit">Show expression</button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          <span className="text-wheat-600">Examples:</span>
          {EXAMPLES.map((x) => (
            <button key={x.label} type="button" className="underline decoration-wheat-300 hover:decoration-wheat-700" onClick={() => setParams(x.params)}>{x.label}</button>
          ))}
        </div>
      </form>

      {cidx && (
        <div className="card mb-4">
          <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-wheat-600" htmlFor="cand-trait">Reported candidate genes by trait</label>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select id="cand-trait" className="input w-auto" value={candTrait}
              onChange={(e) => setParams(e.target.value ? { candidates: e.target.value } : {})}>
              <option value="">Choose a trait…</option>
              <option value="all">All traits ({Object.keys(cidx.genes).length.toLocaleString()} genes)</option>
              {candidateTraits(cidx).map(([t, n]) => <option key={t} value={t}>{t} ({n.toLocaleString()})</option>)}
            </select>
            <span className="text-wheat-600">
              Gene models that the source studies proposed as candidate genes (from the{' '}
              <Link className="underline" to="/data/candidate-genes">Candidate genes</Link> table), with their expression.
            </span>
          </div>
        </div>
      )}

      {r && asmOptions.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="asm">These coordinates are on</label>
          <select id="asm" className="input w-auto py-1" value={asm}
            onChange={(e) => { const n = new URLSearchParams(params); if (e.target.value === 'IWGSC RefSeq v1.0') n.delete('asm'); else n.set('asm', e.target.value); setParams(n) }}>
            <option>IWGSC RefSeq v1.0</option>
            {asmOptions.map((a) => <option key={a}>{a}</option>)}
          </select>
          {converted && <span className="text-green-800">Converted: {converted}</span>}
          <Link className="text-xs underline" to="/convert">Assembly conversion</Link>
        </div>
      )}
      {r && (
        <div className="mb-3 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <strong>{label || 'Region'}</strong> · {r.chr}:{(r.start / 1e6).toFixed(2)}–{(r.end / 1e6).toFixed(2)} Mb on {asm}{asm !== 'IWGSC RefSeq v1.0' ? ', converted to RefSeq v1.0 for the gene list' : ''}.
          QTL positions are taken as published. Most studies since 2018 report RefSeq v1.0 coordinates, but some use
          another assembly (v2.1, or CS42 for older work), where the same numbers point elsewhere. Check the source
          study's assembly before naming a candidate gene.
        </div>
      )}
      {messages.length > 0 && (
        <ul className="mb-3 list-disc rounded border border-wheat-200 p-3 pl-7 text-sm text-wheat-700">
          {messages.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
      {error && <p className="mb-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading && <p className="text-sm text-wheat-600">Loading expression data…</p>}
      {genes && meta && !loading && (
        genes.length ? (
          <>
            <div className="mb-3 inline-flex rounded border border-wheat-200 bg-wheat-100 p-1">
              {([['ranked', 'Ranked genes (prioritisation)'], ['heatmap', 'Expression heatmap']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setView(k)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${view === k ? 'bg-white text-wheat-900 shadow-sm' : 'text-wheat-600 hover:text-wheat-900'}`}>{l}</button>
              ))}
            </div>
            {view === 'ranked'
              ? <GenePriorityTable key={`${region}|${geneParam}|${candTrait}|${traitParam}`} genes={genes} meta={meta} candidates={cidx?.genes}
                  trait={traitParam || undefined} reported={reportedCg} reportedLabel={label}
                  filename={`wheatqtldb_ranked_genes_${r ? regionText(r).replace(/[:]/g, '_') : candTrait ? candTrait.replace(/\W+/g, '_') : 'genes'}.csv`} />
              : <ExpressionHeatmap key={`${region}|${geneParam}|${candTrait}`} genes={genes} meta={meta} notes={notes}
                  candidates={cidx?.genes} initialShow={candTrait ? 'all' : 'expressed'}
                  filename={`wheatqtldb_expression_${r ? regionText(r).replace(/[:]/g, '_') : candTrait ? `candidates_${candTrait.replace(/\W+/g, '_')}` : 'genes'}.csv`} />}
          </>
        ) : <p className="text-sm text-wheat-600">No high-confidence gene found.</p>
      )}

      {meta && (
        <section className="mt-8 text-sm leading-relaxed text-wheat-700">
          <h2 className="mb-2 text-base font-semibold text-wheat-900">About these data</h2>
          <p>
            Expression is the developmental time course of bread wheat cv. Azhurnaya:{' '}
            {meta.n_samples} RNA-seq samples from 32 tissues (ENA {meta.project}), published by{' '}
            <a className="underline" href={meta.doi} target="_blank" rel="noreferrer">Ramírez-González et al. (2018) <em>Science</em> 361:eaar6089</a>{' '}
            and distributed by the <a className="underline" href="http://www.wheat-expression.com/" target="_blank" rel="noreferrer">Wheat Expression Browser (expVIP)</a>.
            Values are the published TPM, not re-quantified, averaged over the replicates and stages of each tissue
            (hover a column name for its sample count). Genes are the {meta.n_genes.toLocaleString()} high-confidence
            RefSeq v1.1 gene models at their IWGSC RefSeq v1.0 positions (Ensembl Plants); {meta.n_expressed.toLocaleString()} reach
            1 TPM in at least one tissue and {meta.n_grain_preferential.toLocaleString()} are grain-preferential.
            The full table is on the <Link className="underline" to="/downloads">Downloads</Link> page.
          </p>
          {cidx?.summary?.genes !== undefined && (
            <p className="mt-2">
              Reported candidate genes: {cidx.summary.genes.toLocaleString()} gene models from the Candidate genes table are
              marked. RefSeq v1.1 ids are matched exactly ({(cidx.summary.matched_v11 ?? 0).toLocaleString()}); v1.0 ids
              are matched to the v1.1 id with the same number ({(cidx.summary.matched_v10_by_number ?? 0).toLocaleString()},
              flagged). {(cidx.summary.refseq_v21_not_mapped ?? 0).toLocaleString()} RefSeq v2.1 ids, which are numbered
              differently, and {(cidx.summary.low_confidence_skipped ?? 0).toLocaleString()} low-confidence models are not
              mapped. Candidate genes recorded only as a symbol or a function cannot be placed on a gene model and are not shown here.
            </p>
          )}
        </section>
      )}
      <div className="mt-6"><PgddPromo context="Found a candidate gene? See its homoeologs, paralogs and conserved neighbours:" /></div>
    </div>
  )
}
