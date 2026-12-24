import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { PgddBlock, PgddMicro, loadPgdd, pgddBlocks, pgddGeneId, pgddLocusUrl, pgddMicrosynteny } from '../lib/externalLinks'

const REL_COLOR: Record<string, string> = { genus: '#15803d', family: '#1d4ed8', order: '#7e22ce' }
const relColor = (r: string) => REL_COLOR[r] ?? '#64748b'
const shortId = (g: string) => g.replace(/^[A-Za-z]+_/, '').replace(/^rna-/, '')
const mb = (bp: number) => (bp / 1e6).toFixed(2)

type Row = { code: string; species: string; relation: string; copies: number; best: PgddBlock }

/**
 * Synteny of one wheat gene in other grass genomes, read live from PGDD 2.0 (Plant Genome Duplication
 * Database): the collinear blocks that contain it, one row per genome, and the microsynteny of its
 * neighbourhood. PGDD's API allows cross-origin reads, so nothing is copied into this site.
 */
export default function PgddSynteny({ gene }: { gene: string }) {
  const [state, setState] = useState<{ id: string | null; rows?: Row[]; nBlocks?: number; micro?: PgddMicro; err?: string } | null>(null)
  useEffect(() => {
    let live = true
    setState(null)
    loadPgdd().then(async () => {
      const id = pgddGeneId(gene)
      if (!id) { live && setState({ id: null }); return }
      try {
        const [b, m] = await Promise.all([pgddBlocks(id), pgddMicrosynteny(id).catch(() => undefined)])
        const by = new Map<string, Row>()
        for (const x of b.blocks) {
          const r = by.get(x.partner_species_code)
          if (!r) by.set(x.partner_species_code, { code: x.partner_species_code, species: x.partner_species, relation: x.relation, copies: 1, best: x })
          else { r.copies++; if (x.score > r.best.score) r.best = x }
        }
        const rows = [...by.values()].sort((a, c) => c.best.score - a.best.score)
        live && setState({ id, rows, nBlocks: b.blocks.length, micro: m })
      } catch (e) { live && setState({ id, err: String(e) }) }
    })
    return () => { live = false }
  }, [gene])

  if (!state) return <p className="text-xs text-wheat-600">Loading synteny from PGDD 2.0…</p>
  if (!state.id) return null
  const head = (
    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
      <h4 className="text-sm font-semibold text-wheat-900">Synteny in other grass genomes <span className="font-normal text-wheat-600">· from PGDD 2.0</span></h4>
      <a className="text-xs underline" href={pgddLocusUrl(state.id)} target="_blank" rel="noreferrer">Full locus page in PGDD 2.0 <ExternalLink className="inline h-3 w-3" /></a>
    </div>
  )
  if (state.err) return <div className="rounded border border-wheat-200 p-2">{head}<p className="text-xs text-wheat-600">PGDD 2.0 could not be reached just now; the link above opens the gene there.</p></div>
  const rows = state.rows ?? []
  const m = state.micro
  return (
    <div className="rounded border border-wheat-200 p-2">
      {head}
      {rows.length === 0 ? <p className="text-xs text-wheat-600">This gene is not in any collinear block in PGDD 2.0 (it may be a dispersed or recently moved copy).</p> : <>
        <p className="mb-1 text-xs text-wheat-700">In {state.nBlocks} collinear block{state.nBlocks === 1 ? '' : 's'}{' '}
          across <b>{rows.length}</b> other genome{rows.length === 1 ? '' : 's'}; {rows.filter((r) => r.best.is_anchor).length} with an anchored one-to-one partner gene.</p>
        <div className="max-h-56 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white text-left text-wheat-600">
              <tr><th className="py-0.5 pr-2">Genome</th><th className="pr-2">Partner gene</th><th className="pr-2">Block</th><th className="pr-2 text-right">Anchors</th><th className="text-right">Copies</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-t border-wheat-100">
                  <td className="py-0.5 pr-2"><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: relColor(r.relation) }} title={`same ${r.relation}`} /><i>{r.species}</i> <span className="text-wheat-500">{r.code}</span></td>
                  <td className="pr-2 font-mono">{r.best.is_anchor && r.best.partner_gene
                    ? <a className="underline" href={pgddLocusUrl(r.best.partner_gene)} target="_blank" rel="noreferrer">{shortId(r.best.partner_gene)}</a>
                    : <span className="font-sans text-wheat-500" title="The region is collinear, but this gene has no one-to-one anchor in it">inside block</span>}</td>
                  <td className="pr-2 font-mono text-wheat-700">{r.best.chr_b}:{mb(r.best.start_b)}–{mb(r.best.end_b)} Mb{r.best.orientation === 'minus' && <span className="font-sans text-wheat-500"> · inverted</span>}</td>
                  <td className="pr-2 text-right tabular-nums">{r.best.anchors}</td>
                  <td className="text-right tabular-nums">{r.copies}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      {m && m.genomes.length > 0 && (
        <div className="mt-2">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-wheat-600">Microsynteny: this gene (outlined) and its neighbours</div>
          <div className="overflow-x-auto">
            <table className="text-[11px]">
              <tbody>
                <tr>
                  <td className="pr-2 text-wheat-600"><i>T. aestivum</i></td>
                  {m.window.map((w, i) => (
                    <td key={w.gene} className="px-px" title={`${shortId(w.gene)}: kept in ${Math.round((m.retention[i] ?? 0) * 100)}% of genomes`}>
                      <span className={`block h-3 w-5 rounded-sm ${i === m.centre ? 'ring-2 ring-red-600' : ''}`} style={{ background: '#a16207', opacity: 0.25 + 0.75 * (m.retention[i] ?? 0) }} />
                    </td>
                  ))}
                </tr>
                {m.genomes.map((g) => (
                  <tr key={g.code}>
                    <td className="whitespace-nowrap pr-2"><i>{g.species}</i> <span className="text-wheat-500">{g.code}{g.orient === 'minus' ? ' ⇄' : ''}</span></td>
                    {g.cells.map((c, i) => (
                      <td key={i} className="px-px">
                        {c ? <a href={pgddLocusUrl(c)} target="_blank" rel="noreferrer" title={shortId(c)}
                              className={`block h-3 w-5 rounded-sm ${i === m.centre ? 'ring-2 ring-red-600' : ''}`} style={{ background: relColor(g.relation) }} />
                          : <span className={`block h-3 w-5 rounded-sm bg-wheat-100 ${i === m.centre ? 'ring-2 ring-red-600' : ''}`} title="no collinear anchor for this neighbour" />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-[11px] text-wheat-500">A filled cell: that neighbour has a collinear anchor in the genome's best block (green same genus, blue same family). An empty cell does not prove the gene is missing; it has no one-to-one anchor. ⇄ inverted block. Data: PGDD 2.0 (Sharma et al. 2026, Nucleic Acids Res 54:D1753).</p>
        </div>
      )}
    </div>
  )
}
