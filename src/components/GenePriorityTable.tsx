import { useEffect, useMemo, useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { downloadCSV } from '../lib/csv'
import { CandidateEntry, ExprMeta, GeneExpr, annotationOn } from '../lib/expression'
import { ensemblGeneUrl } from '../lib/externalLinks'
import { Annotation, TRAIT_RULES_EXPR, evidence, ruleFor } from '../lib/prioritize'

const MAX_ROWS = 300
const Chip = ({ on, label, title }: { on: boolean; label: string; title: string }) => (
  <span title={title} className={`rounded px-1 text-[10px] font-medium ${on ? 'bg-green-100 text-green-800' : 'bg-wheat-100 text-wheat-300 line-through'}`}>{label}</span>
)

/**
 * Genes of an interval ranked by the evidence in lib/prioritize.ts, with every
 * point shown. Trait and tissues can be changed; the CSV carries all columns.
 */
export default function GenePriorityTable({ genes, meta, candidates, trait: initialTrait, filename }: {
  genes: GeneExpr[]; meta: ExprMeta; candidates?: Record<string, CandidateEntry[]>; trait?: string; filename: string
}) {
  const traits = Object.keys(TRAIT_RULES_EXPR)
  const [trait, setTrait] = useState(initialTrait && traits.includes(initialTrait) ? initialTrait : '')
  const [tissues, setTissues] = useState<string[]>(ruleFor(trait).tissues)
  const [annot, setAnnot] = useState<Map<string, Annotation>>(new Map())
  const [onlyScored, setOnlyScored] = useState(false)

  useEffect(() => { setTissues(ruleFor(trait).tissues) }, [trait])
  useEffect(() => {
    let live = true
    const chrs = Array.from(new Set(genes.map((g) => g.chr)))
    Promise.all(chrs.map(annotationOn)).then((ms) => {
      if (!live) return
      const m = new Map<string, Annotation>()
      ms.forEach((x) => x.forEach((v, k) => m.set(k, v)))
      setAnnot(m)
    }).catch(() => {})
    return () => { live = false }
  }, [genes])

  const rule = ruleFor(trait)
  const ranked = useMemo(() => genes
    .map((g) => ({ g, a: annot.get(g.id), c: candidates?.[g.id], e: evidence(g, meta, tissues, rule.keywords, annot.get(g.id), candidates?.[g.id]) }))
    .filter((x) => !onlyScored || x.e.score > 0)
    .sort((x, y) => y.e.score - x.e.score || y.e.tissueTPM - x.e.tissueTPM || x.g.start - y.g.start),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [genes, annot, candidates, tissues, trait, onlyScored, meta])

  const csv = () => downloadCSV(filename, ranked.map(({ g, a, c, e }, i) => ({
    rank: i + 1, gene_id: g.id, chromosome: g.chr, start: g.start, end: g.end, score: e.score,
    expressed_in_trait_tissues: +e.expressed, preferential_to_trait_tissues: +e.preferential,
    annotation_matches_trait: +e.annotation, reported_candidate: +e.candidate,
    trait_tissues: tissues.join('+'), max_group_mean_tpm_in_trait_tissues: e.tissueTPM, peak_group: g.peak ?? '',
    protein_name: a?.name ?? '', domains: a?.domains ?? '', go_process: a?.go ?? '', uniprot: a?.acc ?? '',
    uniprot_reviewed: a ? +a.reviewed : '', reported_candidate_for: c ? c.map((x) => `${x[0]} - ${x[2]}`).join(' | ') : '',
  })))

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-1">Trait
          <select className="input w-auto py-1" value={trait} onChange={(e) => setTrait(e.target.value)}>
            <option value="">(none - expression only)</option>
            {traits.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <span className="flex items-center gap-2">Trait tissues
          {meta.groups.map((g) => (
            <label key={g} className="flex items-center gap-1 capitalize">
              <input type="checkbox" checked={tissues.includes(g)}
                onChange={(e) => setTissues(e.target.checked ? [...tissues, g] : tissues.filter((x) => x !== g))} />{g}
            </label>
          ))}
        </span>
        <label className="flex items-center gap-1"><input type="checkbox" checked={onlyScored} onChange={(e) => setOnlyScored(e.target.checked)} />only genes with evidence</label>
        <span className="flex-1" />
        <button className="btn" onClick={csv} disabled={!ranked.length}><Download className="h-4 w-4" />CSV</button>
      </div>
      <p className="mb-2 text-xs text-wheat-600">
        One point each for: <strong>Expr</strong> expressed in the trait tissues (group mean ≥ 2 TPM) · <strong>Pref</strong> at least
        twice as high there as in any other tissue group · <strong>Func</strong> annotation matches the trait{trait ? ` (${rule.why})` : ''} ·{' '}
        <strong>Cand</strong> proposed as a candidate gene by a study in WheatQTLdb. A ranking to choose genes for follow-up, not proof of causality.
      </p>
      <div className="max-h-[70vh] overflow-auto rounded border border-wheat-200">
        <table className="min-w-full text-xs">
          <thead className="sticky top-0 bg-wheat-100 text-left text-wheat-800">
            <tr>
              <th className="px-2 py-1.5">#</th><th className="px-2">Gene</th><th className="px-2">Score</th><th className="px-2">Evidence</th>
              <th className="px-2 text-right">TPM in trait tissues</th><th className="px-2">Peak</th><th className="px-2">Protein / domains (UniProt, InterPro)</th><th className="px-2">GO process</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-wheat-100 bg-white">
            {ranked.slice(0, MAX_ROWS).map(({ g, a, c, e }, i) => {
              const url = ensemblGeneUrl(g.id)
              return (
                <tr key={g.id} className="align-top hover:bg-wheat-50">
                  <td className="px-2 py-1 tabular-nums text-wheat-500">{i + 1}</td>
                  <td className="whitespace-nowrap px-2 py-1 font-mono">
                    {url ? <a className="inline-flex items-center gap-1 underline decoration-wheat-300" href={url} target="_blank" rel="noreferrer">{g.id}<ExternalLink className="h-3 w-3 text-wheat-400" /></a> : g.id}
                    <div className="font-sans text-[10px] text-wheat-500">{g.chr}:{(g.start / 1e6).toFixed(3)} Mb</div>
                  </td>
                  <td className="px-2 py-1 text-sm font-semibold tabular-nums">{e.score}</td>
                  <td className="whitespace-nowrap px-2 py-1">
                    <span className="inline-flex gap-1">
                      <Chip on={e.expressed} label="Expr" title="Expressed in the trait tissues (group mean ≥ 2 TPM)" />
                      <Chip on={e.preferential} label="Pref" title="≥ 2× higher in the trait tissues than in any other group" />
                      <Chip on={e.annotation} label="Func" title="UniProt name, InterPro domain or GO process matches the trait" />
                      <Chip on={e.candidate} label="Cand" title={c ? c.map((x) => `${x[0]}${x[1] ? ` (${x[1]})` : ''}: ${x[2]}`).join('\n') : 'Not proposed as a candidate gene in WheatQTLdb'} />
                    </span>
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums">{e.tissueTPM.toLocaleString()}</td>
                  <td className="px-2 py-1">{g.peak ?? '–'}</td>
                  <td className="max-w-[30rem] px-2 py-1">
                    {a ? (
                      <>
                        <span className="text-wheat-900">{a.name || '—'}</span>
                        {a.symbol && <span className="ml-1 rounded bg-wheat-100 px-1">{a.symbol}</span>}
                        {!a.reviewed && a.name && <span className="ml-1 text-[10px] text-wheat-400" title="Unreviewed UniProt (TrEMBL) entry: the name is assigned automatically">auto</span>}
                        {a.domains && <div className="text-wheat-500">{a.domains}</div>}
                      </>
                    ) : <span className="text-wheat-300">no annotation</span>}
                  </td>
                  <td className="max-w-[16rem] px-2 py-1 text-wheat-600">{a?.go || ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {ranked.length > MAX_ROWS && <p className="p-2 text-xs text-wheat-600">First {MAX_ROWS} of {ranked.length.toLocaleString()} genes; the CSV has all.</p>}
      </div>
    </div>
  )
}
