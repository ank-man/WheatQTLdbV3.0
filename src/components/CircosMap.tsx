import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleDot } from 'lucide-react'
import { useCSV } from '../lib/useCSV'
import {
  MapItem,
  MetaQTLItem,
  QTLItem,
  EpistaticLink,
  TRAIT_CATEGORIES,
  TRAIT_COLORS,
  TraitCategory,
  CHROMOSOME_LENGTHS,
  GENOME_COLOR_CLASS,
  centromerePosition,
  chromosomeLength,
  chromosomeSortKey,
} from '../lib/map'

interface CircosMapProps {
  items: MapItem[]
  links: EpistaticLink[]
  showQTL: boolean
  showMetaQTL: boolean
  showLinks: boolean
  selectedTraits: string[]
  search?: string
  svgRef?: React.RefObject<SVGSVGElement>
  compact?: boolean
  showLabels?: boolean
  /** Restrict the karyotype ring to one subgenome; other chromosomes drop out entirely. */
  genomeFilter?: 'all' | 'A' | 'B' | 'D'
}

const SIZE = 900
const COMPACT_VIEW = 720
const CX = SIZE / 2
const CY = SIZE / 2

// Ring radii, outermost first. Both the MetaQTL and QTL bands are split into
// one thin track per trait category - matching the manuscript circos figure
// (scripts/metaqtl_circos_figure.R), which plots MetaQTL this way - rather
// than one shared ring, so a bar's/tick's radial position also encodes its
// trait, not just its colour.
// Ring radii, outermost first (see the ring legend under the plot).
const R_LABEL = 430
const R_SCALE_LABEL = 397
const R_CHROM_OUT = 376
const R_CHROM_IN = 358
const R_GENE_OUT = 353
const R_GENE_IN = 327
const R_HEAT_OUT = 322
const R_HEAT_IN = 311
// QTL ticks are the densest track, so they get the outer (longer) circumference.
const R_QTLTRACKS_OUT = 306
const R_QTLTRACKS_IN = 206
const R_METATRACKS_OUT = 202
const R_METATRACKS_IN = 126
const R_CHORD = 120
const MAX_TRACK = 9 // px: a trait track never gets thicker than this

const GROUP_GAP_DEG = 3.2 // extra gap between homoeologous groups
const SUBGENOME_PAIR_COLOR: Record<string, string> = { AB: '#8a7fb8', AD: '#c99a3e', BD: '#4fa3a0' }
const TRANSLOCATION_COLOR = '#d62728'

type Block = [string, number, number, string, number, number, number, number]
type Hotspot = { hotspot_id: string; chromosome: string; start: string; end: string; size_mb: string; n_studies: string; dominant_category: string; n_genes: string }
type Landscape = { bin_mb: number; chromosomes: Record<string, { length: number; genes: number[] }> }
type Tracks = { scale: boolean; genes: boolean; heat: boolean; hotspots: boolean; collinearity: boolean }

const GAP_DEG = 1.1
const HEAT_BINS = 60
const MAX_CHORDS = 1500

type Hover =
  | { kind: 'item'; x: number; y: number; item: MapItem }
  | { kind: 'block'; x: number; y: number; block: Block; shared: string[] }
  | { kind: 'hotspot'; x: number; y: number; h: Hotspot }
  | { kind: 'link'; x: number; y: number; link: EpistaticLink }
  | { kind: 'chr'; x: number; y: number; chr: string; qtl: number; meta: number }

const deg2rad = (d: number) => (d * Math.PI) / 180

function polar(r: number, angleDeg: number) {
  // 0deg at 12 o'clock, increasing clockwise
  const a = deg2rad(angleDeg - 90)
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) }
}

function arcPath(r0: number, r1: number, a0: number, a1: number) {
  const largeArc = a1 - a0 > 180 ? 1 : 0
  const p0 = polar(r1, a0)
  const p1 = polar(r1, a1)
  const p2 = polar(r0, a1)
  const p3 = polar(r0, a0)
  return [
    `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)}`,
    `A ${r1} ${r1} 0 ${largeArc} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `L ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `A ${r0} ${r0} 0 ${largeArc} 0 ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    'Z',
  ].join(' ')
}

function heatColor(t: number) {
  const h = 48 - t * 48
  const l = 82 - t * 38
  return `hsl(${h}, 90%, ${l}%)`
}

const RIBBON_HALF_DEG = 0.16

// Filled ribbon band between two loci, matching circlize's circos.genomicLink
// style used in the manuscript figure (scripts/metaqtl_circos_figure.R) -
// a translucent band that bows through a shared control point, rather than a
// single hairline stroke.
function ribbonPath(a1: number, a2: number, ctrl: { x: number; y: number }) {
  const p1a = polar(R_CHORD, a1 - RIBBON_HALF_DEG)
  const p1b = polar(R_CHORD, a1 + RIBBON_HALF_DEG)
  const p2a = polar(R_CHORD, a2 - RIBBON_HALF_DEG)
  const p2b = polar(R_CHORD, a2 + RIBBON_HALF_DEG)
  return [
    `M ${p1a.x.toFixed(2)} ${p1a.y.toFixed(2)}`,
    `Q ${ctrl.x.toFixed(2)} ${ctrl.y.toFixed(2)} ${p2b.x.toFixed(2)} ${p2b.y.toFixed(2)}`,
    `L ${p2a.x.toFixed(2)} ${p2a.y.toFixed(2)}`,
    `Q ${ctrl.x.toFixed(2)} ${ctrl.y.toFixed(2)} ${p1b.x.toFixed(2)} ${p1b.y.toFixed(2)}`,
    'Z',
  ].join(' ')
}

// Collinear block ribbon: an arc on each chromosome joined by two curves through the centre region.
function blockRibbon(a1s: number, a1e: number, a2s: number, a2e: number, r: number) {
  const p = (a: number) => polar(r, a)
  const sep = (x: number, y: number) => { let d = Math.abs(x - y); return d > 180 ? 360 - d : d }
  const ctrl = (x: number, y: number) => {
    let mid = (x + y) / 2
    if (Math.abs(x - y) > 180) mid = (mid + 180) % 360
    return polar(r * Math.max(0, 1 - sep(x, y) / 150) * 0.55, mid)
  }
  const [P1s, P1e, P2s, P2e] = [p(a1s), p(a1e), p(a2s), p(a2e)]
  const c1 = ctrl(a1e, a2s), c2 = ctrl(a2e, a1s)
  const f = (n: number) => n.toFixed(2)
  return `M ${f(P1s.x)} ${f(P1s.y)} A ${r} ${r} 0 0 1 ${f(P1e.x)} ${f(P1e.y)} Q ${f(c1.x)} ${f(c1.y)} ${f(P2s.x)} ${f(P2s.y)} `
    + `A ${r} ${r} 0 0 1 ${f(P2e.x)} ${f(P2e.y)} Q ${f(c2.x)} ${f(c2.y)} ${f(P1s.x)} ${f(P1s.y)} Z`
}

export default function CircosMap({
  items,
  links,
  showQTL,
  showMetaQTL,
  showLinks,
  selectedTraits,
  search = '',
  svgRef,
  compact = false,
  showLabels = true,
  genomeFilter = 'all',
}: CircosMapProps) {
  const [hover, setHover] = useState<Hover | null>(null)
  const [interOnly, setInterOnly] = useState(false)
  const [group, setGroup] = useState<string>('all')
  const [focus, setFocus] = useState<string | null>(null)
  const [tracks, setTracks] = useState<Tracks>({ scale: true, genes: true, heat: true, hotspots: true, collinearity: true })
  const [collinColor, setCollinColor] = useState<'pair' | 'shared'>('pair')
  const navigate = useNavigate()
  const hotspotCsv = useCSV<Hotspot>('hotspots.csv')
  const [blocks, setBlocks] = useState<Block[]>([])
  const [land, setLand] = useState<Landscape | null>(null)
  useEffect(() => {
    const base = import.meta.env.BASE_URL
    fetch(`${base}data/homoeolog_blocks.json`).then((r) => r.json()).then(setBlocks).catch(() => {})
    fetch(`${base}data/landscape.json`).then((r) => r.json()).then(setLand).catch(() => {})
  }, [])
  const toggle = (k: keyof Tracks) => setTracks((t) => ({ ...t, [k]: !t[k] }))

  // Full wheat karyotype by default, but a subgenome filter drops the other
  // chromosomes out of the ring entirely (rather than leaving empty arcs),
  // so the remaining 7 chromosomes re-fill the circle proportionally.
  const chromosomes = useMemo(() => {
    const all = Object.keys(CHROMOSOME_LENGTHS).sort((a, b) => chromosomeSortKey(a) - chromosomeSortKey(b))
    return all.filter((c) => (genomeFilter === 'all' || c.endsWith(genomeFilter)) && (group === 'all' || c.startsWith(group)))
  }, [genomeFilter, group])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const onRing = new Set(chromosomes)
    return items.filter((item) => {
      if (!onRing.has(item.chromosome)) return false
      if (item.type === 'qtl' && !showQTL) return false
      if (item.type === 'metaqtl' && !showMetaQTL) return false
      if (selectedTraits.length > 0 && !selectedTraits.includes(item.trait)) return false
      if (q) {
        const hay = `${item.name} ${item.trait} ${item.raw.parameter || ''} ${item.raw.candidate_gene || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, showQTL, showMetaQTL, selectedTraits, search, chromosomes])

  const filteredLinks = useMemo(() => {
    if (!showLinks) return []
    const valid = links.filter((l) => {
      if (selectedTraits.length > 0 && !selectedTraits.includes(l.trait)) return false
      if (interOnly && l.chromosome1 === l.chromosome2) return false
      if (focus && l.chromosome1 !== focus && l.chromosome2 !== focus) return false
      return chromosomes.includes(l.chromosome1) && chromosomes.includes(l.chromosome2)
    })
    return valid.slice(0, MAX_CHORDS)
  }, [links, showLinks, selectedTraits, chromosomes, interOnly, focus])

  // Angular layout: each chromosome gets a slice proportional to its length
  const layout = useMemo(() => {
    const total = chromosomes.reduce((s, c) => s + chromosomeLength(c), 0)
    const groupBreak = (i: number) => chromosomes[(i + 1) % chromosomes.length][0] !== chromosomes[i][0]
    const nBreaks = chromosomes.filter((_, i) => groupBreak(i)).length
    const usable = 360 - GAP_DEG * chromosomes.length - GROUP_GAP_DEG * nBreaks
    const map = new Map<string, { start: number; end: number }>()
    let cursor = 0
    chromosomes.forEach((chr, i) => {
      const span = (chromosomeLength(chr) / total) * usable
      map.set(chr, { start: cursor, end: cursor + span })
      cursor += span + GAP_DEG + (groupBreak(i) ? GROUP_GAP_DEG : 0)
    })
    return map
  }, [chromosomes])

  const angleFor = (chr: string, pos: number) => {
    const slice = layout.get(chr)
    if (!slice) return 0
    const len = chromosomeLength(chr)
    const ratio = Math.max(0, Math.min(pos / len, 1))
    return slice.start + ratio * (slice.end - slice.start)
  }

  // QTL density per chromosome bin, for the heatmap ring
  const heat = useMemo(() => {
    const byChr = new Map<string, number[]>()
    chromosomes.forEach((chr) => byChr.set(chr, Array(HEAT_BINS).fill(0)))
    filtered.forEach((item) => {
      if (item.type !== 'qtl') return
      const bins = byChr.get(item.chromosome)
      if (!bins) return
      const len = chromosomeLength(item.chromosome)
      const b = Math.min(Math.floor((item.point / len) * HEAT_BINS), HEAT_BINS - 1)
      bins[Math.max(0, b)]++
    })
    let max = 1
    byChr.forEach((bins) => bins.forEach((c) => (max = Math.max(max, c))))
    return { byChr, max }
  }, [filtered, chromosomes])


  // Only categories that have something to draw get a track, so a filtered view gets fewer, thicker tracks.
  const metaCats = useMemo(() => TRAIT_CATEGORIES.filter((t) => filtered.some((i) => i.type === 'metaqtl' && i.trait === t)), [filtered])
  const qtlCats = useMemo(() => TRAIT_CATEGORIES.filter((t) => filtered.some((i) => i.type === 'qtl' && i.trait === t)), [filtered])
  const track = (cats: readonly string[], outR: number, inR: number, trait: string) => {
    const h = Math.min(MAX_TRACK, (outR - inR) / Math.max(1, cats.length))
    const idx = cats.indexOf(trait)
    const r1 = outR - idx * h
    return { r0: r1 - h * 0.8, r1 }
  }

  // MetaQTL trait categories on each side of a block: a category present on both homoeologues marks a
  // candidate conserved (homoeologous) QTL.
  const visBlocks = useMemo(() => {
    if (!tracks.collinearity) return []
    const metas = filtered.filter((i): i is MetaQTLItem => i.type === 'metaqtl')
    const catsIn = (chr: string, a: number, b: number) =>
      new Set(metas.filter((m) => m.chromosome === chr && Math.max(m.start, m.end) >= a && Math.min(m.start, m.end) <= b).map((m) => m.trait))
    return blocks
      .filter((b) => chromosomes.includes(b[0]) && chromosomes.includes(b[3]))
      .map((b) => {
        const c1 = catsIn(b[0], b[1], b[2]); const c2 = catsIn(b[3], b[4], b[5])
        return { b, shared: [...c1].filter((t) => c2.has(t)) }
      })
  }, [blocks, chromosomes, filtered, tracks.collinearity])
  const nShared = visBlocks.filter((v) => v.shared.length).length
  const nTrans = visBlocks.filter((v) => v.b[0][0] !== v.b[3][0]).length
  const geneMax = useMemo(() => {
    if (!land) return 1
    let m = 1
    Object.values(land.chromosomes).forEach((c) => c.genes.forEach((g) => (m = Math.max(m, g))))
    return m
  }, [land])
  const hotspots = useMemo(() => hotspotCsv.data.filter((h) => chromosomes.includes(h.chromosome)), [hotspotCsv.data, chromosomes])
  const faded = (c1: string, c2: string) => !!focus && c1 !== focus && c2 !== focus

  const qtlCount = filtered.filter((i) => i.type === 'qtl').length
  const metaCount = filtered.filter((i) => i.type === 'metaqtl').length

  if (chromosomes.length === 0) {
    return (
      <div className="card flex flex-col items-center justify-center py-16 text-center">
        <CircleDot className="h-10 w-10 text-wheat-400 dark:text-wheat-500" />
        <p className="mt-3 text-wheat-700 dark:text-wheat-300">No QTLs or MetaQTLs match the current filters.</p>
      </div>
    )
  }

  const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-xs transition ${on ? 'border-green-600 bg-green-50 text-green-800 dark:border-green-500 dark:bg-green-900/40 dark:text-green-100' : 'border-wheat-200 text-wheat-600 hover:bg-wheat-100 dark:border-ink-700 dark:text-wheat-300'}`
  const groups = ['all', '1', '2', '3', '4', '5', '6', '7']

  return (
    <div className="w-full">
      <div className="card overflow-hidden">
        <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <CircleDot className="h-5 w-5 text-green-700 dark:text-green-400" />
            <h3 className="text-lg font-semibold text-wheat-900 dark:text-wheat-50">Circos genome view</h3>
          </div>
          <div className="text-sm text-wheat-700 dark:text-wheat-300">
            <span className="font-semibold text-wheat-900 dark:text-wheat-50">{qtlCount.toLocaleString()}</span> QTL ·{' '}
            <span className="font-semibold text-wheat-900 dark:text-wheat-50">{metaCount.toLocaleString()}</span> MetaQTL ·{' '}
            <span className="font-semibold text-wheat-900 dark:text-wheat-50">{hotspots.length}</span> hotspots
            {tracks.collinearity && <> · <span className="font-semibold text-wheat-900 dark:text-wheat-50">{visBlocks.length}</span> collinear blocks</>}
            {showLinks && <> · <span className="font-semibold text-wheat-900 dark:text-wheat-50">{filteredLinks.length.toLocaleString()}</span> epistatic links</>}
            {links.length > MAX_CHORDS && showLinks && <span className="ml-2 text-xs text-amber-600">(capped at {MAX_CHORDS.toLocaleString()})</span>}
          </div>
        </div>

        {/* Track and view controls */}
        <div className="mb-4 space-y-2 rounded-xl border border-wheat-200 bg-wheat-100/60 p-3 dark:border-ink-700 dark:bg-ink-900/40">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-28 text-xs font-semibold uppercase tracking-wider text-wheat-500">Tracks</span>
            {([['scale', 'Mb scale'], ['hotspots', 'Hotspots'], ['genes', 'Gene density'], ['heat', 'QTL density'], ['collinearity', 'Homoeologous collinearity']] as [keyof Tracks, string][]).map(([k, l]) => (
              <button key={k} type="button" className={chip(tracks[k])} onClick={() => toggle(k)} aria-pressed={tracks[k]}>{l}</button>
            ))}
            {showLinks && (
              <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 text-xs text-wheat-700 dark:text-wheat-300">
                <input type="checkbox" className="h-3.5 w-3.5 accent-green-700" checked={interOnly} onChange={(e) => setInterOnly(e.target.checked)} />
                Epistatic: inter-chromosomal only
              </label>
            )}
          </div>
          {tracks.collinearity && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 w-28 text-xs font-semibold uppercase tracking-wider text-wheat-500">Colour blocks</span>
              <button type="button" className={chip(collinColor === 'pair')} onClick={() => setCollinColor('pair')}>by subgenome pair</button>
              <button type="button" className={chip(collinColor === 'shared')} onClick={() => setCollinColor('shared')}>by shared MetaQTL trait ({nShared})</button>
              <span className="text-xs text-wheat-500">{nTrans > 0 && <>· <span style={{ color: TRANSLOCATION_COLOR }}>■</span> {nTrans} blocks between non-homoeologous chromosomes (4A–5A–7B translocation)</>}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-28 text-xs font-semibold uppercase tracking-wider text-wheat-500">Group</span>
            {groups.map((g) => (
              <button key={g} type="button" className={chip(group === g)} onClick={() => { setGroup(g); setFocus(null) }}>{g === 'all' ? 'All 21' : `Group ${g}`}</button>
            ))}
            <span className="ml-2 text-xs text-wheat-500">Click a chromosome to focus its links; double-click to list its QTL.</span>
          </div>
        </div>

        <div className="flex justify-center overflow-x-auto">
          <svg
            ref={svgRef}
            width={compact ? COMPACT_VIEW : SIZE}
            height={compact ? COMPACT_VIEW : SIZE}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="max-w-full select-none"
            fontFamily="Inter, system-ui, sans-serif"
          >
            <defs>
              <filter id="circosGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#000" floodOpacity="0.18" />
              </filter>
              <radialGradient id="circosCore">
                <stop offset="0" stopColor="#f0fdf4" stopOpacity="0.9" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx={CX} cy={CY} r={R_CHORD} fill="url(#circosCore)" className="dark:opacity-10" />

            {/* Homoeologous collinear blocks (Ensembl Compara homoeolog pairs chained into blocks) */}
            {tracks.collinearity && (
              <g>
                {visBlocks.map(({ b, shared }, k) => {
                  const [c1, s1, e1, c2, s2, e2] = b
                  const trans = c1[0] !== c2[0]
                  const pair = [c1.slice(-1), c2.slice(-1)].sort().join('')
                  let color = trans ? TRANSLOCATION_COLOR : SUBGENOME_PAIR_COLOR[pair] ?? '#999'
                  let op = trans ? 0.55 : 0.2
                  if (collinColor === 'shared') {
                    if (shared.length) { color = TRAIT_COLORS[shared[0] as TraitCategory] ?? color; op = 0.65 }
                    else if (!trans) { color = '#9ca3af'; op = 0.07 }
                  }
                  if (faded(c1, c2)) op = 0.03
                  const isH = hover?.kind === 'block' && hover.block === b
                  return (
                    <path key={k} d={blockRibbon(angleFor(c1, s1), angleFor(c1, e1), angleFor(c2, s2), angleFor(c2, e2), R_CHORD)}
                      fill={color} fillOpacity={isH ? 0.9 : op} stroke={color} strokeOpacity={isH ? 1 : op * 0.8} strokeWidth={0.3}
                      className="cursor-pointer"
                      onMouseEnter={(e) => setHover({ kind: 'block', x: e.clientX, y: e.clientY, block: b, shared })}
                      onMouseMove={(e) => setHover({ kind: 'block', x: e.clientX, y: e.clientY, block: b, shared })}
                      onMouseLeave={() => setHover(null)} />
                  )
                })}
              </g>
            )}

            {/* Epistatic chords */}
            <g>
              {filteredLinks.map((l) => {
                const a1 = angleFor(l.chromosome1, l.point1)
                const a2 = angleFor(l.chromosome2, l.point2)
                let sep = Math.abs(a2 - a1)
                if (sep > 180) sep = 360 - sep
                const ctrlR = R_CHORD * (1 - sep / 180)
                let midAngle = (a1 + a2) / 2
                if (Math.abs(a2 - a1) > 180) midAngle = (midAngle + 180) % 360
                const ctrl = polar(ctrlR, midAngle)
                const color = TRAIT_COLORS[l.trait as TraitCategory] ?? '#9e9e9e'
                const isHovered = hover?.kind === 'link' && hover.link.id === l.id
                return (
                  <path key={l.id} d={ribbonPath(a1, a2, ctrl)} fill={color} fillOpacity={isHovered ? 0.85 : 0.32}
                    stroke={color} strokeOpacity={isHovered ? 0.9 : 0.4} strokeWidth={0.4} className="cursor-pointer"
                    onMouseEnter={(e) => setHover({ kind: 'link', x: e.clientX, y: e.clientY, link: l })}
                    onMouseMove={(e) => setHover({ kind: 'link', x: e.clientX, y: e.clientY, link: l })}
                    onMouseLeave={() => setHover(null)} />
                )
              })}
            </g>

            {/* QTL ticks: one track per trait category present */}
            {showQTL && (
              <g>
                {qtlCats.map((trait) => {
                  const { r0, r1 } = track(qtlCats, R_QTLTRACKS_OUT, R_QTLTRACKS_IN, trait)
                  return <g key={trait}>{chromosomes.map((chr) => { const sl = layout.get(chr)!; return <path key={chr} d={arcPath(r0, r1, sl.start, sl.end)} fill="currentColor" className="text-wheat-100 dark:text-ink-700" /> })}</g>
                })}
                {filtered.filter((i): i is QTLItem => i.type === 'qtl').map((q) => {
                  const a = angleFor(q.chromosome, q.point)
                  const { r0, r1 } = track(qtlCats, R_QTLTRACKS_OUT, R_QTLTRACKS_IN, q.trait)
                  const p0 = polar(r0, a), p1 = polar(r1, a)
                  const color = TRAIT_COLORS[q.trait as TraitCategory] ?? '#9e9e9e'
                  return (
                    <line key={q.id} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke={color} strokeWidth={1.1}
                      strokeOpacity={focus && q.chromosome !== focus ? 0.15 : 0.75} className="cursor-pointer"
                      onMouseEnter={(e) => setHover({ kind: 'item', x: e.clientX, y: e.clientY, item: q })}
                      onMouseMove={(e) => setHover({ kind: 'item', x: e.clientX, y: e.clientY, item: q })}
                      onMouseLeave={() => setHover(null)} />
                  )
                })}
              </g>
            )}

            {/* MetaQTL intervals: one track per trait category present */}
            {showMetaQTL && (
              <g>
                {metaCats.map((trait) => {
                  const { r0, r1 } = track(metaCats, R_METATRACKS_OUT, R_METATRACKS_IN, trait)
                  return <g key={trait}>{chromosomes.map((chr) => { const sl = layout.get(chr)!; return <path key={chr} d={arcPath(r0, r1, sl.start, sl.end)} fill="currentColor" className="text-wheat-100 dark:text-ink-700" /> })}</g>
                })}
                {filtered.filter((i): i is MetaQTLItem => i.type === 'metaqtl').map((m) => {
                  const { r0, r1 } = track(metaCats, R_METATRACKS_OUT, R_METATRACKS_IN, m.trait)
                  const a0 = angleFor(m.chromosome, Math.min(m.start, m.end))
                  const a1 = angleFor(m.chromosome, Math.max(m.start, m.end))
                  const color = TRAIT_COLORS[m.trait as TraitCategory] ?? '#9e9e9e'
                  const slice = layout.get(m.chromosome)!
                  const minWidth = (slice.end - slice.start) * 0.004
                  return (
                    <path key={m.id} d={arcPath(r0, r1, a0, Math.max(a1, a0 + minWidth))} fill={color}
                      fillOpacity={focus && m.chromosome !== focus ? 0.15 : 0.85} stroke={color} strokeWidth={0.5} className="cursor-pointer"
                      onMouseEnter={(e) => setHover({ kind: 'item', x: e.clientX, y: e.clientY, item: m })}
                      onMouseMove={(e) => setHover({ kind: 'item', x: e.clientX, y: e.clientY, item: m })}
                      onMouseLeave={() => setHover(null)} />
                  )
                })}
              </g>
            )}

            {/* QTL density heat ring */}
            {showQTL && tracks.heat && (
              <g>
                {chromosomes.map((chr) => {
                  const bins = heat.byChr.get(chr) ?? []
                  const slice = layout.get(chr)!
                  const step = (slice.end - slice.start) / HEAT_BINS
                  return bins.map((count, i) => (
                    <path key={`${chr}-h-${i}`} d={arcPath(R_HEAT_IN, R_HEAT_OUT, slice.start + i * step, slice.start + (i + 1) * step + 0.02)}
                      fill={heatColor(Math.sqrt(count / heat.max))} stroke="none" />
                  ))
                })}
              </g>
            )}

            {/* Gene density: histogram of RefSeq v1.1 HC genes per 10 Mb */}
            {tracks.genes && land && (
              <g>
                {chromosomes.map((chr) => {
                  const c = land.chromosomes[chr]
                  if (!c) return null
                  const binBp = land.bin_mb * 1e6
                  const sl = layout.get(chr)!
                  return (
                    <g key={chr}>
                      <path d={arcPath(R_GENE_IN, R_GENE_OUT, sl.start, sl.end)} fill="currentColor" className="text-wheat-50 dark:text-ink-800" opacity={0.6} />
                      {c.genes.map((g, i) => {
                        const a0 = angleFor(chr, i * binBp), a1 = angleFor(chr, Math.min((i + 1) * binBp, c.length))
                        const h = (R_GENE_OUT - R_GENE_IN) * Math.sqrt(g / geneMax)
                        return <path key={i} d={arcPath(R_GENE_IN, R_GENE_IN + h, a0, a1 + 0.02)} fill="#16a34a" fillOpacity={0.55} />
                      })}
                    </g>
                  )
                })}
              </g>
            )}

            {/* Mb scale */}
            {tracks.scale && (
              <g className="pointer-events-none text-wheat-500 dark:text-wheat-400">
                {chromosomes.map((chr) => {
                  const len = chromosomeLength(chr)
                  const out = []
                  for (let mb = 0; mb * 1e6 <= len; mb += 50) {
                    const a = angleFor(chr, mb * 1e6)
                    const major = mb % 100 === 0
                    const p0 = polar(R_CHROM_OUT + 1, a), p1 = polar(R_CHROM_OUT + (major ? 8 : 4), a)
                    out.push(<line key={mb} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="currentColor" strokeWidth={major ? 0.8 : 0.5} />)
                    if (mb > 0 && mb % 200 === 0) {
                      const t = polar(R_SCALE_LABEL, a)
                      out.push(<text key={`t${mb}`} x={t.x} y={t.y} textAnchor="middle" dominantBaseline="middle" fontSize={7} fill="currentColor">{mb}</text>)
                    }
                  }
                  return <g key={chr}>{out}</g>
                })}
              </g>
            )}

            {/* Chromosome arcs + labels */}
            <g>
              {chromosomes.map((chr) => {
                const slice = layout.get(chr)!
                const mid = (slice.start + slice.end) / 2
                const label = polar(R_LABEL, mid)
                const cen = angleFor(chr, chromosomeLength(chr) * centromerePosition(chr))
                const cenP0 = polar(R_CHROM_IN, cen)
                const cenP1 = polar(R_CHROM_OUT, cen)
                const chrQtl = filtered.filter((i) => i.chromosome === chr && i.type === 'qtl').length
                const chrMeta = filtered.filter((i) => i.chromosome === chr && i.type === 'metaqtl').length
                const dim = !!focus && focus !== chr
                return (
                  <g key={chr} opacity={dim ? 0.45 : 1}>
                    <path
                      d={arcPath(R_CHROM_IN, R_CHROM_OUT, slice.start, slice.end)}
                      fill="currentColor"
                      className={`cursor-pointer ${GENOME_COLOR_CLASS[chr.slice(-1)] ?? 'text-wheat-200 dark:text-wheat-700'}`}
                      stroke={focus === chr ? '#14532d' : 'currentColor'}
                      strokeWidth={focus === chr ? 2 : 0.75}
                      filter="url(#circosGlow)"
                      onClick={() => setFocus((f) => (f === chr ? null : chr))}
                      onDoubleClick={() => navigate(`/search?chromosome=${chr}`)}
                      onMouseEnter={(e) => setHover({ kind: 'chr', x: e.clientX, y: e.clientY, chr, qtl: chrQtl, meta: chrMeta })}
                      onMouseMove={(e) => setHover({ kind: 'chr', x: e.clientX, y: e.clientY, chr, qtl: chrQtl, meta: chrMeta })}
                      onMouseLeave={() => setHover(null)}
                    />
                    <line x1={cenP0.x} y1={cenP0.y} x2={cenP1.x} y2={cenP1.y} stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.6}
                      className="pointer-events-none text-wheat-700 dark:text-wheat-300" />
                    {showLabels && (
                      <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle"
                        className={`pointer-events-none fill-current text-[14px] font-bold ${focus === chr ? 'text-green-800 dark:text-green-300' : ''}`}>
                        {chr}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>

            {/* Hotspots: red band on the chromosome and a marker outside it */}
            {tracks.hotspots && (
              <g>
                {hotspots.map((h) => {
                  const sl = layout.get(h.chromosome)
                  if (!sl) return null
                  const a0 = angleFor(h.chromosome, +h.start), a1 = Math.max(angleFor(h.chromosome, +h.end), a0 + 0.5)
                  const am = (a0 + a1) / 2
                  const tip = polar(R_CHROM_OUT + 2, am), l = polar(R_CHROM_OUT + 11, am - 0.9), r = polar(R_CHROM_OUT + 11, am + 0.9)
                  const ev = (e: React.MouseEvent) => setHover({ kind: 'hotspot', x: e.clientX, y: e.clientY, h })
                  return (
                    <g key={h.hotspot_id} className="cursor-pointer" onMouseEnter={ev} onMouseMove={ev} onMouseLeave={() => setHover(null)}
                      onClick={() => navigate(`/search?q=${encodeURIComponent(`${h.chromosome}:${Math.round(+h.start / 1e6)}-${Math.round(+h.end / 1e6)} Mb`)}`)}>
                      <path d={arcPath(R_CHROM_IN, R_CHROM_OUT, a0, a1)} fill="#b91c1c" fillOpacity={0.85} />
                      <path d={`M ${tip.x} ${tip.y} L ${l.x} ${l.y} L ${r.x} ${r.y} Z`} fill="#b91c1c" stroke="white" strokeWidth={0.6} />
                    </g>
                  )
                })}
              </g>
            )}

            {/* Centre caption */}
            <text x={CX} y={CY - 10} textAnchor="middle" className="pointer-events-none fill-current text-[13px] font-semibold opacity-85">
              {focus ? `Chromosome ${focus}` : 'WheatQTLdb V3.0'}
            </text>
            <text x={CX} y={CY + 7} textAnchor="middle" className="pointer-events-none fill-current text-[9px] opacity-60">
              {focus ? 'click it again to clear' : 'IWGSC RefSeq v1.0'}
            </text>
          </svg>
        </div>

        {/* Ring legend */}
        <div className="mt-4 grid gap-4 border-t border-wheat-200 pt-4 text-xs dark:border-ink-700 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-semibold text-wheat-800 dark:text-wheat-100">Outer: scale, chromosomes, hotspots</p>
            <p className="text-wheat-600 dark:text-wheat-400">Ticks every 50 Mb, labelled every 200 Mb. Arc length is physical length; the dark tick is the centromere; homoeologous groups are separated by wider gaps. <span className="font-semibold text-red-700">Red</span> bands and markers are QTL hotspots (click to open the region).</p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {(['A', 'B', 'D'] as const).map((g) => (
                <span key={g} className="inline-flex items-center gap-1 text-wheat-600 dark:text-wheat-400">
                  <span className={`h-2.5 w-2.5 rounded-full ${GENOME_COLOR_CLASS[g]}`} style={{ backgroundColor: 'currentColor' }} />
                  {g} subgenome
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="font-semibold text-wheat-800 dark:text-wheat-100">Gene density and QTL density</p>
            <p className="text-wheat-600 dark:text-wheat-400"><span className="text-green-700">Green histogram</span>: high-confidence genes per 10 Mb (square-root scale), dense at the chromosome ends. Heat ring: QTL per bin for the current filter (square-root scale).</p>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-3 w-24 rounded bg-gradient-to-r from-[hsl(48,90%,82%)] via-[hsl(24,90%,65%)] to-[hsl(0,90%,44%)]" />
              <span className="text-wheat-600 dark:text-wheat-400">few → many QTL</span>
            </div>
          </div>
          <div>
            <p className="font-semibold text-wheat-800 dark:text-wheat-100">QTL, then MetaQTL tracks</p>
            <p className="text-wheat-600 dark:text-wheat-400">One ring per trait category that has records in the current filter, in legend order; select traits to get fewer, thicker rings.</p>
          </div>
          <div>
            <p className="font-semibold text-wheat-800 dark:text-wheat-100">Centre: collinearity and epistasis</p>
            <p className="text-wheat-600 dark:text-wheat-400">
              Ribbons join collinear homoeologous blocks ({blocks.length} blocks from Ensembl Compara one-to-one homoeologs):{' '}
              <span style={{ color: SUBGENOME_PAIR_COLOR.AB }}>A–B</span>, <span style={{ color: SUBGENOME_PAIR_COLOR.AD }}>A–D</span>,{' '}
              <span style={{ color: SUBGENOME_PAIR_COLOR.BD }}>B–D</span>, <span style={{ color: TRANSLOCATION_COLOR }}>translocated</span>.
              Colour by shared MetaQTL trait to see QTL conserved between homoeologues. Thin chords are epistatic QTL pairs.
            </p>
          </div>
        </div>

        {/* Trait legend */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-wheat-200 pt-4 dark:border-ink-700">
          {TRAIT_CATEGORIES.map((trait) => {
            const active = selectedTraits.length === 0 || selectedTraits.includes(trait)
            return (
              <div key={trait} className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition ${
                active ? 'border-wheat-200 bg-white text-wheat-800 dark:border-ink-700 dark:bg-ink-800 dark:text-wheat-100'
                  : 'border-transparent bg-wheat-100 text-wheat-400 opacity-60 dark:bg-ink-700 dark:text-wheat-500'}`}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: TRAIT_COLORS[trait] }} />
                <span className="max-w-[10rem] truncate">{trait}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Tooltip */}
      {hover && (
        <div
          className="fixed z-50 max-w-xs rounded-xl border border-wheat-200 dark:border-ink-700 bg-white dark:bg-ink-800 p-3 text-xs shadow-xl"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          {hover.kind === 'chr' && (
            <>
              <div className="mb-1 font-semibold text-wheat-900 dark:text-wheat-50">Chromosome {hover.chr}</div>
              <div className="text-wheat-700 dark:text-wheat-300">
                <div>{(chromosomeLength(hover.chr) / 1_000_000).toFixed(1)} Mb</div>
                <div>{hover.qtl.toLocaleString()} QTLs · {hover.meta.toLocaleString()} MetaQTLs</div>
              </div>
            </>
          )}
          {hover.kind === 'item' && (
            <>
              <div
                className="mb-2 rounded-md px-2 py-1 text-xs font-semibold text-white"
                style={{ backgroundColor: TRAIT_COLORS[hover.item.trait as TraitCategory] }}
              >
                {hover.item.type === 'qtl' ? 'QTL' : 'MetaQTL'} · {hover.item.name}
              </div>
              <div className="space-y-0.5 text-wheat-700 dark:text-wheat-300">
                <div><span className="font-medium">Chromosome:</span> {hover.item.chromosome}</div>
                <div><span className="font-medium">Trait:</span> {hover.item.trait}</div>
                <div><span className="font-medium">Position:</span> {(hover.item.point / 1_000_000).toFixed(2)} Mb</div>
                {hover.item.raw.pve && <div><span className="font-medium">PVE / R²:</span> {hover.item.raw.pve}</div>}
              </div>
            </>
          )}
          {hover.kind === 'block' && (() => {
            const [c1, s1, e1, c2, s2, e2, n, o] = hover.block
            const trans = c1[0] !== c2[0]
            return (
              <>
                <div className="mb-1 font-semibold text-wheat-900 dark:text-wheat-50">{trans ? 'Translocated collinear block' : 'Homoeologous collinear block'}</div>
                <div className="space-y-0.5 text-wheat-700 dark:text-wheat-300">
                  <div>{c1}: {(s1 / 1e6).toFixed(1)}–{(e1 / 1e6).toFixed(1)} Mb</div>
                  <div>{c2}: {(s2 / 1e6).toFixed(1)}–{(e2 / 1e6).toFixed(1)} Mb {o < 0 && <span className="text-wheat-500">(inverted)</span>}</div>
                  <div>{n.toLocaleString()} one-to-one homoeolog pairs</div>
                  {hover.shared.length > 0
                    ? <div className="mt-1 text-green-800 dark:text-green-300"><span className="font-medium">MetaQTL on both copies:</span> {hover.shared.join(', ')}</div>
                    : <div className="mt-1 text-wheat-500">No trait has MetaQTL on both copies (current filter)</div>}
                </div>
              </>
            )
          })()}
          {hover.kind === 'hotspot' && (
            <>
              <div className="mb-1 rounded-md bg-red-700 px-2 py-1 font-semibold text-white">Hotspot {hover.h.hotspot_id}</div>
              <div className="space-y-0.5 text-wheat-700 dark:text-wheat-300">
                <div>{hover.h.chromosome}: {(+hover.h.start / 1e6).toFixed(0)}–{(+hover.h.end / 1e6).toFixed(0)} Mb ({hover.h.size_mb} Mb)</div>
                <div>{hover.h.n_studies} independent studies · {hover.h.n_genes} genes</div>
                <div>Mostly: {hover.h.dominant_category}</div>
                <div className="mt-1 text-wheat-500">Click to open this region in Search</div>
              </div>
            </>
          )}
          {hover.kind === 'link' && (
            <>
              <div
                className="mb-2 rounded-md px-2 py-1 text-xs font-semibold text-white"
                style={{ backgroundColor: TRAIT_COLORS[hover.link.trait as TraitCategory] }}
              >
                Epistatic · {hover.link.name}
              </div>
              <div className="space-y-0.5 text-wheat-700 dark:text-wheat-300">
                <div>
                  <span className="font-medium">Locus 1:</span> {hover.link.chromosome1} @ {(hover.link.point1 / 1_000_000).toFixed(2)} Mb
                </div>
                <div>
                  <span className="font-medium">Locus 2:</span> {hover.link.chromosome2} @ {(hover.link.point2 / 1_000_000).toFixed(2)} Mb
                </div>
                <div><span className="font-medium">Trait:</span> {hover.link.trait}</div>
                {hover.link.raw.lod && <div><span className="font-medium">LOD:</span> {hover.link.raw.lod}</div>}
                {hover.link.raw.pve && <div><span className="font-medium">PVE:</span> {hover.link.raw.pve}</div>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
