/**
 * The card behind every record id: one QTL, GWAS association or meta-QTL, with everything the
 * database knows about it in one place — where it sits, what the study measured and how, which
 * other studies found something in the same place, whether it falls in a hotspot or a meta-QTL,
 * the genes inside it, and the paper it came from.
 *
 * Opened with openLocus('SQ00123') from any table, and deep-linkable as ?locus=SQ00123.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Flame, X } from 'lucide-react'
import { loadCSV } from '../lib/csv'
import { QTLRecord, MetaQTLRecord } from '../lib/types'
import { isPhysicalPosition, normalizeTrait, parsePositionInterval } from '../lib/map'
import { referenceUrl } from '../lib/externalLinks'
import { openGene, openRegionHeatmap } from './ExprProfile'
import { loadPutative } from './PutativeCell'

type Hotspot = {
  hotspot_id: string; chromosome: string; start: string; end: string
  n_studies: string; dominant_category: string; top_traits: string
}
type Bundle = {
  qtl: QTLRecord[]; mqtl: MetaQTLRecord[]; hs: Hotspot[]
  byId: Map<string, QTLRecord | MetaQTLRecord>
}
let bundle: Bundle | null = null
let pendingBundle: Promise<Bundle> | null = null
function loadBundle(): Promise<Bundle> {
  if (bundle) return Promise.resolve(bundle)
  pendingBundle ??= Promise.all([
    loadCSV<QTLRecord>('qtl.csv'),
    loadCSV<MetaQTLRecord>('metaqtl.csv'),
    loadCSV<Hotspot>('hotspots.csv'),
  ]).then(([qtl, mqtl, hs]) => {
    const byId = new Map<string, QTLRecord | MetaQTLRecord>()
    qtl.forEach((r) => byId.set(r.id, r))
    mqtl.forEach((r) => byId.set(r.id, r))
    bundle = { qtl, mqtl, hs, byId }
    return bundle
  })
  return pendingBundle
}

let push: ((id: string | null) => void) | null = null
export const openLocus = (id: string) => push?.(id)

const mb = (n: number) => `${(n / 1e6).toFixed(2)} Mb`
const num = (n: number) => n.toLocaleString()

/** Only a physical interval has a span; a cM position is a different coordinate system. */
function span(r: { chromosome?: string; position_interval?: string }): { start: number; end: number } | null {
  const p = parsePositionInterval(r.position_interval || '')
  if (!isPhysicalPosition(p)) return null
  if (p.start != null && p.end != null) return { start: p.start, end: p.end }
  if (p.point != null) return { start: p.point, end: p.point }
  return null
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return (
    <div className="flex gap-3 border-b border-wheat-100 py-1.5 last:border-0">
      <dt className="w-40 flex-shrink-0 text-xs uppercase tracking-wide text-wheat-500">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm text-wheat-800">{children}</dd>
    </div>
  )
}

function Card({ id, onClose }: { id: string; onClose: () => void }) {
  const [b, setB] = useState<Bundle | null>(bundle)
  const [cands, setCands] = useState<{ gene: string; name: string; score: number }[] | null>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { loadBundle().then(setB).catch(() => {}) }, [])
  useEffect(() => {
    loadPutative().then((t) => {
      const v = t.records[id]
      setCands(v ? v.map(([gi, s]) => ({ gene: t.genes[gi], name: t.names[gi], score: s })) : [])
    }).catch(() => setCands([]))
  }, [id])

  const r = b?.byId.get(id) as (QTLRecord & MetaQTLRecord) | undefined
  const here = useMemo(() => {
    if (!b || !r) return null
    const s = span(r)
    if (!s) return null
    const chr = r.chromosome
    const overlapping = b.qtl.filter((o) => {
      if (o.id === id || o.chromosome !== chr) return false
      const t = span(o)
      return !!t && t.start <= s.end && t.end >= s.start
    })
    const sameTrait = overlapping.filter((o) => normalizeTrait(o) === normalizeTrait(r))
    const studies = new Set(overlapping.map((o) => o.reference || o.doi).filter(Boolean))
    const inMeta = b.mqtl.filter((m) => {
      if (m.chromosome !== chr) return false
      const t = span(m)
      return !!t && t.start <= s.end && t.end >= s.start
    })
    const inHot = b.hs.filter((h) => h.chromosome === chr && +h.start <= s.end && +h.end >= s.start)
    return { s, overlapping, sameTrait, studies, inMeta, inHot }
  }, [b, r, id])

  if (!b) return <p className="p-2 text-sm text-wheat-600">Loading the record…</p>
  if (!r) return <p className="p-2 text-sm text-wheat-700">No record with the id <span className="font-mono">{id}</span>.</p>

  const isMeta = !!(r as MetaQTLRecord).mqtl_name
  const kind = isMeta ? 'Meta-QTL' : 'QTL'
  const name = (r as MetaQTLRecord).mqtl_name || r.qtl_name || r.parameter || r.id
  const url = referenceUrl(r.doi, r.reference)
  const regionLabel = `${name} (${r.chromosome})`

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-2 pr-8">
        <h3 className="text-lg font-bold text-wheat-900">{name}</h3>
        <span className={`rounded px-2 py-0.5 text-xs font-semibold ${isMeta ? 'bg-plum-100 text-plum-800' : 'bg-green-100 text-green-800'}`}>{kind}</span>
        <span className="font-mono text-xs text-wheat-500">{r.id}</span>
      </div>
      <p className="mt-0.5 text-sm text-wheat-600">
        {[r.trait, r.parameter, normalizeTrait(r)]
          .filter((v, i, a) => v && a.indexOf(v) === i).join(' · ')}
        {r.year ? ` · ${r.year}` : ''}
      </p>
      <button type="button" className="mt-1 text-xs text-wheat-500 underline hover:text-wheat-800"
              onClick={() => {
                const u = `${window.location.origin}${window.location.pathname}?locus=${encodeURIComponent(r.id)}`
                navigator.clipboard?.writeText(u).then(() => setCopied(true)).catch(() => {})
              }}>{copied ? 'Link copied' : 'Copy a link to this record'}</button>

      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-wheat-500">Where it is</h4>
          <dl className="mt-1">
            <Row label="Chromosome">{r.chromosome}</Row>
            <Row label="Interval (IWGSC RefSeq v2.1)">
              {here?.s
                ? <>{r.chromosome}:{num(here.s.start)}–{num(here.s.end)} ({mb(here.s.start)}–{mb(here.s.end)}
                  {here.s.end > here.s.start ? `, ${((here.s.end - here.s.start) / 1e6).toFixed(2)} Mb wide` : ''})</>
                : <span className="text-wheat-500">
                    {r.position_interval
                      ? `${r.position_interval} — a genetic (cM) position, not placed on the physical map`
                      : 'no position on record'}
                  </span>}
            </Row>
            <Row label="Markers">{r.associated_markers || <span className="text-wheat-400">—</span>}</Row>
          </dl>
          {here?.s && (
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <button className="btn px-2 py-1 text-xs" onClick={() => openRegionHeatmap(regionLabel, r.chromosome, here.s.start, here.s.end)}>Genes and expression here</button>
              <Link className="btn px-2 py-1 text-xs" onClick={onClose}
                    to="/map">Show on the map</Link>
              <Link className="btn px-2 py-1 text-xs" onClick={onClose}
                    to={`/convert?region=${encodeURIComponent(`${r.chromosome}:${here.s.start}-${here.s.end}`)}&from=${encodeURIComponent('IWGSC RefSeq v2.1')}`}>Convert to another assembly</Link>
            </div>
          )}
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-wheat-500">What the study found</h4>
          <dl className="mt-1">
            <Row label="Method">{r.method || <span className="text-wheat-400">—</span>}</Row>
            <Row label="Population">{[r.cross, r.population].filter(Boolean).join(' · ') || <span className="text-wheat-400">—</span>}</Row>
            <Row label="PVE / R²">{r.pve ? `${r.pve}` : <span className="text-wheat-400">—</span>}</Row>
            <Row label="Treatment">{r.treatment || <span className="text-wheat-400">—</span>}</Row>
            <Row label="Reported candidate">{r.candidate_gene
              ? <button className="font-mono underline" onClick={() => openGene(r.candidate_gene!.split(/[;,\s]+/)[0])}>{r.candidate_gene}</button>
              : <span className="text-wheat-400">none reported</span>}</Row>
            <Row label="Publication">
              {url ? <a className="underline" href={url} target="_blank" rel="noreferrer">{r.reference || r.doi} <ExternalLink className="inline h-3 w-3" /></a> : (r.reference || <span className="text-wheat-400">—</span>)}
            </Row>
          </dl>
        </div>
      </div>

      {here && (
        <div className="mt-4 rounded-lg border border-wheat-200 bg-wheat-50 p-3">
          <h4 className="text-xs font-bold uppercase tracking-wide text-wheat-500">What else is in the same place</h4>
          <ul className="mt-1.5 space-y-1 text-sm text-wheat-800">
            <li>
              {here.overlapping.length > 0
                ? <>Its interval overlaps <strong>{num(here.overlapping.length)}</strong> other records from{' '}
                    <strong>{num(here.studies.size)}</strong> publications, {num(here.sameTrait.length)} of them for the same trait class.</>
                : 'No other record in the database overlaps this interval.'}
            </li>
            {here.inHot.map((h) => (
              <li key={h.hotspot_id} className="flex items-start gap-1.5">
                <Flame className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-orange-500" />
                <span>
                  Inside hotspot <Link className="font-semibold underline" to={`/hotspots?chr=${encodeURIComponent(h.chromosome)}`} onClick={onClose}>{h.hotspot_id}</Link>{' '}
                  ({h.chromosome}:{mb(+h.start)}–{mb(+h.end)}, {h.n_studies} studies, mostly {h.dominant_category.toLowerCase()}).
                </span>
              </li>
            ))}
            {here.inMeta.length > 3 ? (
              <li>
                Falls in {here.inMeta.length} meta-QTL:{' '}
                {here.inMeta.map((m, i) => (
                  <span key={m.id}>{i > 0 && ', '}
                    <button className="font-semibold underline" onClick={() => openLocus(m.id)}>{m.mqtl_name || m.id}</button>
                  </span>
                ))}.
              </li>
            ) : here.inMeta.map((m) => (
              <li key={m.id}>
                Falls in meta-QTL <button className="font-semibold underline" onClick={() => openLocus(m.id)}>{m.mqtl_name || m.id}</button>{' '}
                for {m.trait.toLowerCase()}.
              </li>
            ))}
            {cands && cands.length > 0 && (
              <li>
                Ranked candidates by position:{' '}
                {cands.slice(0, 4).map((c, i) => (
                  <span key={c.gene}>
                    {i > 0 && ', '}
                    <button className="font-mono underline" title={c.name} onClick={() => openGene(c.gene)}>{c.gene}</button>
                    <span className="text-xs text-wheat-500"> {c.score}/4</span>
                  </span>
                ))}
                {cands.length > 4 && <> and {cands.length - 4} more</>}.
              </li>
            )}
          </ul>
          {here.overlapping.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-semibold text-green-700">List the overlapping records</summary>
              <div className="mt-1.5 max-h-56 overflow-y-auto rounded border border-wheat-200 bg-white">
                <table className="w-full text-xs">
                  <tbody>
                    {here.overlapping.slice(0, 200).map((o) => (
                      <tr key={o.id} className="border-b border-wheat-100 last:border-0">
                        <td className="px-2 py-1">
                          <button className="font-mono underline" onClick={() => openLocus(o.id)}>{o.id}</button>
                        </td>
                        <td className="px-2 py-1">{o.trait}</td>
                        <td className="px-2 py-1 text-wheat-500">{o.reference}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {here.overlapping.length > 200 && <p className="px-2 py-1 text-xs text-wheat-500">first 200 of {num(here.overlapping.length)}</p>}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  )
}

export function LocusDialogHost() {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => { push = setId; return () => { push = null } }, [])
  // deep link: ?locus=SQ00123 on any page
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('locus')
    if (q) setId(q)
  }, [])
  useEffect(() => {
    if (!id) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setId(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [id])
  if (!id) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
         onClick={() => setId(null)} role="dialog" aria-modal="true">
      <div className="relative mt-10 w-full max-w-4xl rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <button className="absolute right-3 top-3 text-wheat-500 hover:text-wheat-900" onClick={() => setId(null)} aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        <Card id={id} onClose={() => setId(null)} />
      </div>
    </div>
  )
}

/** The id cell in every table: click it for the card. */
export function LocusLink({ id, children }: { id: string; children?: React.ReactNode }) {
  return (
    <button type="button" className="font-mono text-sm underline decoration-wheat-300 hover:decoration-wheat-800"
            title="Open the record card" onClick={() => openLocus(id)}>
      {children ?? id}
    </button>
  )
}
