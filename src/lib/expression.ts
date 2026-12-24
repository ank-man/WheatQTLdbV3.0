import { ASSEMBLIES, DEFAULT_ASSEMBLY } from './assemblies'
import { dataUrl } from './dataUrl'

/**
 * Gene expression across wheat development (scripts/build_expression.py).
 *
 * Source: Ramirez-Gonzalez et al. (2018) Science 361:eaar6089, 209 samples of
 * cv. Azhurnaya (PRJEB25639), published TPM on RefSeq v1.1 gene models; gene
 * coordinates on IWGSC RefSeq v1.0 from Ensembl Plants. One file per
 * chromosome is fetched only when a view needs it.
 */

export type ExprMeta = {
  tissues: string[]
  tissue_group: string[]
  groups: string[]
  samples_per_tissue: number[]
  n_samples: number
  n_genes: number
  n_expressed: number
  n_grain_preferential: number
  assembly: string
  source: string
  doi: string
  project: string
}

export type GeneExpr = {
  id: string
  chr: string
  start: number
  end: number
  strand: string
  /** Tissue specificity 0-1 (null when not expressed anywhere). */
  tau: number | null
  /** Tissue group with the highest mean TPM, or null when max TPM < 1. */
  peak: string | null
  grainPref: boolean
  tpm: number[]
  max: number
}

type Row = [string, number, number, string, number, number, number, ...number[]]

const cache = new Map<string, Promise<unknown>>()
function getJSON<T>(name: string): Promise<T> {
  if (!cache.has(name)) {
    const p = fetch(dataUrl(`expression/${name}`)).then((r) => {
      if (!r.ok) throw new Error(`Could not load expression data (${name}, HTTP ${r.status})`)
      return r.json()
    })
    p.catch(() => cache.delete(name))
    cache.set(name, p)
  }
  return cache.get(name) as Promise<T>
}

export const exprMeta = () => getJSON<ExprMeta>('meta.json')

export const CHROMOSOMES = Array.from({ length: 7 }, (_, i) => ['A', 'B', 'D'].map((g) => `${i + 1}${g}`)).flat()

export async function genesOn(chr: string): Promise<GeneExpr[]> {
  const [rows, meta] = await Promise.all([getJSON<Row[]>(`${chr}.json`), exprMeta()])
  return rows.map(([id, start, end, strand, tau, peak, gp, ...tpm]) => ({
    id, chr, start, end, strand,
    tau: tau < 0 ? null : tau / 100,
    peak: peak < 0 ? null : meta.groups[peak],
    grainPref: gp === 1,
    tpm,
    max: Math.max(...tpm),
  }))
}

/** Genes whose midpoint lies in [start, end). */
export async function genesIn(chr: string, start: number, end: number): Promise<GeneExpr[]> {
  const genes = await genesOn(chr)
  return genes.filter((g) => { const mid = (g.start + g.end) / 2; return mid >= start && mid < end })
}

/** Chromosome encoded in a RefSeq gene id: TraesCS5A02G391700 -> 5A. */
export function chrOfGene(id: string): string | null {
  const m = id.trim().match(/^TraesCS([1-7][ABD])0[12]G\d{6}/i)
  return m ? m[1].toUpperCase() : null
}

export type GeneHit = { query: string; gene: GeneExpr | null; note?: string }

/**
 * Look up gene ids. RefSeq v1.1 ids (02G) are matched exactly. A v1.0 id (01G)
 * is matched to the v1.1 id with the same number when one exists - IWGSC kept
 * the number of every gene model that v1.1 did not change - and that is said
 * in the note, so the user can check it.
 */
export async function findGenes(ids: string[]): Promise<GeneHit[]> {
  const out: GeneHit[] = []
  for (const raw of ids) {
    const q = raw.trim().replace(/^\((?:HC|LC)\)\s*/i, '').replace(/\.\d+$/, '')
    const chr = chrOfGene(q)
    if (!chr) { out.push({ query: raw, gene: null, note: 'not a RefSeq gene id (TraesCS…G…)' }); continue }
    const genes = await genesOn(chr)
    const v11 = q.toUpperCase().replace(/^(TRAESCS[1-7][ABD])01G/, '$102G').replace(/^TRAESCS/, 'TraesCS')
    const g = genes.find((x) => x.id.toUpperCase() === v11.toUpperCase()) ?? null
    out.push({
      query: raw, gene: g,
      note: !g ? 'no high-confidence gene with this id in RefSeq v1.1'
        : /01G/i.test(q) ? `RefSeq v1.0 id matched to v1.1 ${g.id} by number` : undefined,
    })
  }
  return out
}

export type Region = { chr: string; start: number; end: number }

export const MAX_REGION_BP = 30_000_000
const lengthOf = (chr: string) => ASSEMBLIES[DEFAULT_ASSEMBLY]?.lengths[chr] ?? Infinity

/** "1A:100000000-105000000", "1A:100-105 Mb", "chr1A 100.5 Mb". */
export function parseRegion(text: string): Region | null {
  const s = text.replace(/,/g, '').trim()
  const m = s.match(/^(?:chr)?([1-7][ABD])\s*[: ]\s*([\d.]+)\s*(?:[-–]\s*([\d.]+))?\s*(mb|kb|bp)?$/i)
  if (!m) return null
  const unit = (m[4] || '').toLowerCase()
  const f = unit === 'mb' ? 1e6 : unit === 'kb' ? 1e3 : 1
  const a = parseFloat(m[2]) * f
  const b = m[3] ? parseFloat(m[3]) * f : a
  return { chr: m[1].toUpperCase(), start: Math.max(0, Math.round(Math.min(a, b))), end: Math.round(Math.max(a, b)) }
}

/**
 * The physical interval of a QTL / MetaQTL record, if it has one: a base-pair
 * interval (or Mb interval) in the position field, else in the markers field.
 * A single position is widened to +/- 1 Mb. Positions past the end of the
 * chromosome on RefSeq v1.0 are rejected, as are intervals wider than 30 Mb
 * (too wide to point to genes). Returns null for cM positions.
 */
export function recordRegion(chromosome?: string, ...fields: (string | undefined)[]): Region | null {
  const chr = String(chromosome ?? '').toUpperCase().replace(/^CHR/, '').trim()
  if (!/^[1-7][ABD]$/.test(chr)) return null
  for (const raw of fields) {
    const s = String(raw ?? '').replace(/,/g, '').trim()
    if (!s) continue
    let a: number | null = null, b: number | null = null
    const mb = s.match(/^[~≈\s]*([\d.]+)\s*(?:[-–]\s*([\d.]+))?\s*mb$/i)
    const bp = s.match(/^[~≈\s]*(\d{5,})\s*(?:[-–~]\s*(\d{5,}))?\s*(?:bp)?$/i)
    if (mb) { a = parseFloat(mb[1]) * 1e6; b = mb[2] ? parseFloat(mb[2]) * 1e6 : null }
    else if (bp) { a = +bp[1]; b = bp[2] ? +bp[2] : null }
    if (a === null) continue
    let start = b === null ? a - 1e6 : Math.min(a, b)
    let end = b === null ? a + 1e6 : Math.max(a, b)
    if (Math.max(a, b ?? a) > lengthOf(chr)) return null
    if (end - start > MAX_REGION_BP) return null
    start = Math.max(0, Math.round(start)); end = Math.round(end)
    return { chr, start, end }
  }
  return null
}

export const regionText = (r: Region) => `${r.chr}:${r.start}-${r.end}`

/** A reported candidate gene: [trait, QTL name, reference, doi, candidate-gene id, matched from v1.0 id 0/1]. */
export type CandidateEntry = [string, string, string, string, string, number]
export type CandidateIndex = { genes: Record<string, CandidateEntry[]>; summary: Record<string, number> }

export const candidateIndex = () => getJSON<CandidateIndex>('candidates.json')

/** Every candidate gene (optionally of one trait) with its expression. */
export async function candidateGenes(trait?: string): Promise<GeneExpr[]> {
  const idx = await candidateIndex()
  const ids = Object.entries(idx.genes)
    .filter(([, es]) => !trait || es.some((e) => e[0].split(/;\s*/).includes(trait)))
    .map(([id]) => id)
  const byChr = new Map<string, Set<string>>()
  ids.forEach((id) => {
    const c = chrOfGene(id)
    if (c) { if (!byChr.has(c)) byChr.set(c, new Set()); byChr.get(c)!.add(id) }
  })
  const parts = await Promise.all(Array.from(byChr.entries()).map(async ([c, set]) =>
    (await genesOn(c)).filter((g) => set.has(g.id))))
  return parts.flat()
}

/** Traits with their number of candidate genes, most first. */
export function candidateTraits(idx: CandidateIndex): [string, number][] {
  const m = new Map<string, Set<string>>()
  Object.entries(idx.genes).forEach(([id, es]) => es.forEach((e) => e[0].split(/;\s*/).forEach((t) => {
    if (!t) return
    if (!m.has(t)) m.set(t, new Set())
    m.get(t)!.add(id)
  })))
  return Array.from(m.entries()).map(([t, s]) => [t, s.size] as [string, number]).sort((a, b) => b[1] - a[1])
}

/** UniProt-based annotation of the genes on one chromosome (scripts/build_gene_annotation.py). */
export async function annotationOn(chr: string): Promise<Map<string, import('./prioritize').Annotation>> {
  const rows = await getJSON<Record<string, [string, string, string, string, number, string]>>(`annot/${chr}.json`)
  return new Map(Object.entries(rows).map(([id, [name, symbol, domains, go, rev, acc]]) =>
    [id, { name, symbol, domains, go, reviewed: rev === 1, acc }]))
}
