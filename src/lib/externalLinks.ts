import { DEFAULT_ASSEMBLY } from './assemblies'
import { dataUrl } from './dataUrl'

/**
 * Deep links from a record out to the community resources that hold more about
 * it than this database does.
 *
 * GrainGenes is the curatorial home of wheat gene symbols, markers and maps, so
 * a gene like Vrn-A1 or Fhb1 has a far richer record there than here. Its pages
 * sit behind bot protection, which is why this project does not scrape them -
 * but a person following a link arrives in a normal browser and passes that
 * challenge, so linking is both correct and the right division of labour.
 */

const GG = 'https://graingenes.org/cgi-bin/GG3/report.cgi'

/** A GrainGenes record page for a gene symbol, marker or QTL name. */
export function grainGenesUrl(
  name: string,
  cls: 'gene' | 'marker' | 'qtl' | 'locus' | 'map' = 'gene'
): string | null {
  const n = (name || '').trim()
  if (!n) return null
  // Compound symbols such as "Lr46/Yr29" are two records in GrainGenes; link
  // the first, which is the one the record is filed under.
  const primary = n.split(/[/,;]/)[0].trim()
  if (!primary) return null
  return `${GG}?class=${cls}&name=${encodeURIComponent(primary)}`
}

/**
 * GrainGenes search for a name that may not match a record exactly - its class
 * browser with a wildcard either side, so "Rht-B1" also finds "Rht-B1b".
 */
export function grainGenesSearchUrl(
  query: string,
  cls: 'gene' | 'marker' | 'qtl' | 'locus' | 'map' = 'gene'
): string | null {
  const q = (query || '').trim()
  return q ? `${GG.replace('report.cgi', 'browse.cgi')}?class=${cls}&query=${encodeURIComponent(`*${q}*`)}` : null
}

export type GeneKind = 'symbol' | 'model' | 'text'

/**
 * What kind of thing one candidate-gene value is. A gene MODEL id
 * (TraesCS5A02G391700, TRITD2Bv1G013040) is an annotation feature and belongs
 * in Ensembl Plants; a short SYMBOL (Vrn-A1, Lr34, TaGW2) is what GrainGenes
 * curates; anything longer or with spaces is descriptive text, not an
 * identifier, and is not linked anywhere.
 */
export function geneKind(value: string): GeneKind {
  const g = (value || '').trim().replace(/^\((?:HC|LC)\)\s*/i, '')
  if (/^(Traes|TRITD|TRIAE|TraesTL)/i.test(g)) return 'model'
  if (/^[A-Za-z][\w.-]{1,17}$/.test(g) && /\d|-/.test(g) && !/^\d/.test(g)) return 'symbol'
  return 'text'
}

/**
 * Parse a position that may be written as "~ 575 Mb", "575000000",
 * "12.5-18.3 Mb" or plain base pairs, and return base pairs.
 * Returns null when the value is a genetic-map (cM) position, since those
 * cannot be shown on a physical browser.
 */
export function positionToBp(raw: string | number | undefined | null): number | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw).replace(/,/g, '').trim()
  if (!s) return null
  const mb = s.match(/([\d.]+)\s*mb/i)
  if (mb) return Math.round(parseFloat(mb[1]) * 1e6)
  const kb = s.match(/([\d.]+)\s*kb/i)
  if (kb) return Math.round(parseFloat(kb[1]) * 1e3)
  const range = s.match(/^[~≈\s]*([\d.]+)\s*[-–]\s*([\d.]+)/)
  if (range) {
    const a = parseFloat(range[1]), b = parseFloat(range[2])
    const mid = (a + b) / 2
    return mid >= 1000 ? Math.round(mid) : null
  }
  const one = s.match(/^[~≈\s]*([\d.]+)$/)
  if (one) {
    const v = parseFloat(one[1])
    // below 1000 this is almost certainly cM, not bp
    return v >= 1000 ? Math.round(v) : null
  }
  return null
}

/**
 * Ensembl Plants genome-browser view around a physical position.
 *
 * Ensembl Plants serves IWGSC RefSeq v1.0 coordinates for Triticum aestivum,
 * so a position recorded against a different assembly will land in the wrong
 * place. `assembly` is therefore required to be the default (v1.0) for a link
 * to be offered at all, rather than silently sending the user somewhere wrong.
 */
export function ensemblPlantsUrl(
  chromosome: string,
  positionBp: number,
  flankBp = 500_000,
  assembly: string = DEFAULT_ASSEMBLY
): string | null {
  if (!chromosome || !Number.isFinite(positionBp)) return null
  if (assembly !== DEFAULT_ASSEMBLY) return null
  const chr = chromosome.toUpperCase().replace(/^CHR/, '')
  if (!/^[1-7][ABD]$/.test(chr)) return null
  const from = Math.max(1, positionBp - flankBp)
  const to = positionBp + flankBp
  return `https://plants.ensembl.org/Triticum_aestivum/Location/View?r=${chr}:${from}-${to}`
}

/** NCBI assembly page, so a user can see the reference a position belongs to. */
export function ncbiAssemblyUrl(accession: string): string | null {
  return accession ? `https://www.ncbi.nlm.nih.gov/datasets/genome/${accession}/` : null
}

export function doiUrl(doi?: string | null): string | null {
  if (!doi) return null
  const d = String(doi).trim()
  if (!d) return null
  if (/^https?:\/\//i.test(d)) return d
  const m = d.match(/10\.\d{4,9}\/\S+/)
  return m ? `https://doi.org/${m[0]}` : null
}

/**
 * Ensembl Plants gene page for an annotation gene model.
 *
 * Gene-model ids are assembly-specific, and the release is encoded in the id
 * itself: TraesCS5A01G... is IWGSC RefSeq v1.0, ...02G... is v1.1 and ...03G...
 * is v2.1. Ensembl Plants serves the v1.1 annotation for Triticum aestivum, so
 * only an 02G id resolves there; a v1.0 or v2.1 id is returned as null rather
 * than linked to a page that will not exist. Durum models (TRITD...) resolve
 * against Triticum turgidum, which Ensembl Plants also carries.
 */
export function ensemblGeneUrl(gene: string): string | null {
  const g = (gene || '').trim().replace(/^\((?:HC|LC)\)\s*/i, '').replace(/\.\d+$/, '')
  if (!g) return null
  if (/^TraesCS(?:U|[1-7][ABD])0[12]G\d{6}(LC)?$/i.test(g)) {
    // a v1.0 id (01G) opens the v1.1 gene with the same number, which IWGSC kept for unchanged models
    const v11 = g.replace(/^(TraesCS(?:U|[1-7][ABD]))01G/i, '$102G')
    return `https://plants.ensembl.org/Triticum_aestivum/Gene/Summary?g=${encodeURIComponent(v11)}`
  }
  if (/^TRITD[1-7][ABU]v1G\d{6}$/i.test(g)) {
    return `https://plants.ensembl.org/Triticum_turgidum/Gene/Summary?g=${encodeURIComponent(g)}`
  }
  return null
}

/**
 * EnsemblPlants search, for a gene model from an assembly release Ensembl does
 * not serve directly - it still finds the gene by name in most cases, which is
 * more useful than offering nothing.
 */
export function ensemblSearchUrl(gene: string, species = 'Triticum_aestivum'): string | null {
  const g = (gene || '').trim()
  return g ? `https://plants.ensembl.org/${species}/Search/Results?q=${encodeURIComponent(g)}` : null
}

/** NCBI Nucleotide record for a GenBank/EMBL accession (e.g. BE293342, AY485644.1). */
export function ncbiNucleotideUrl(accession: string): string | null {
  const a = (accession || '').trim()
  return a ? `https://www.ncbi.nlm.nih.gov/nuccore/${encodeURIComponent(a)}` : null
}

/** NCBI Nucleotide search restricted to wheat, for a marker or sequence name. */
export function ncbiNucleotideSearchUrl(term: string): string | null {
  const t = (term || '').trim()
  return t ? `https://www.ncbi.nlm.nih.gov/nuccore/?term=${encodeURIComponent(`${t} AND Triticum[Organism]`)}` : null
}

/** A GenBank-style nucleotide accession: 1 letter + 5 digits or 2 letters + 6 digits (optionally .version). */
export function isNucleotideAccession(s: string): boolean {
  return /^(?:[A-Z]\d{5}|[A-Z]{2}\d{6}|(?:NC|NG|NM|NR|NT|NW|XM|XR)_\d{6,9})(?:\.\d+)?$/.test((s || '').trim())
}

export type MarkerLink = { label: string; url: string | null; title: string; ncbi: string | null }

/** NCBI search across all databases (Gene, Protein, Nucleotide, PubMed ...), restricted to Triticum. */
export function ncbiSearchAllUrl(term: string): string {
  return `https://www.ncbi.nlm.nih.gov/search/all/?term=${encodeURIComponent(`${term.trim()} Triticum`)}`
}

// Accession-like marker names that scripts/verify_marker_accessions.py confirmed as Triticeae records
// in NCBI Nucleotide. Others (many are unrelated records, e.g. human ESTs) are not linked.
let verified: Set<string> | null = null
let verifiedP: Promise<Set<string>> | null = null
export function loadVerifiedAccessions(): Promise<Set<string>> {
  if (verified) return Promise.resolve(verified)
  verifiedP ??= fetch(dataUrl(`ncbi_marker_accessions.json`))
    .then((r) => (r.ok ? r.json() : {})).then((j) => (verified = new Set(Object.keys(j)))).catch(() => (verified = new Set()))
  return verifiedP
}

/**
 * Split a markers field into its parts and link each part only where the target is known to work:
 *  - a base-pair position or interval on a known chromosome -> Ensembl Plants (RefSeq v1.0);
 *  - a SNP named by its position ("S2B_4988834", "4B_210584670", "s5A_483300731") -> Ensembl Plants;
 *  - a GenBank accession verified as a Triticeae sequence -> NCBI Nucleotide.
 * Other marker names (SSR, DArT, array SNP names) have no reliable public page and are shown as text.
 */
// Studies whose bare numbers in the markers field are marker IDs (DArTseq clone numbers), not positions
// (public/data/position_flags.json, from scripts/wheat_regions.py).
let idStudies: Set<string> | null = null
let idP: Promise<Set<string>> | null = null
export function loadIdStudies(): Promise<Set<string>> {
  if (idStudies) return Promise.resolve(idStudies)
  idP ??= fetch(dataUrl(`position_flags.json`)).then((r) => (r.ok ? r.json() : {}))
    .then((j: Record<string, string[]>) => (idStudies = new Set(Object.entries(j).filter(([, f]) => f.includes('associated_markers')).map(([k]) => k))))
    .catch(() => (idStudies = new Set()))
  return idP
}

export function markerLinks(raw: string | null | undefined, chromosome?: string, ok: Set<string> = verified ?? new Set(), numbersAreIds = false): MarkerLink[] {
  const s = String(raw ?? '').trim()
  if (!s) return []
  if (numbersAreIds && /^[\d\s,.\-–~]+$/.test(s)) return [{ label: s, url: null, title: 'Marker ID (not a position)', ncbi: null }]
  const chr = String(chromosome ?? '').toUpperCase().replace(/^CHR/, '').trim()
  const iv = s.replace(/,/g, '').match(/^\s*(\d{5,})\s*(?:[-–~]|to)\s*(\d{5,})\s*$/)
  if (iv && /^[1-7][ABD]$/.test(chr)) {
    const a = Math.min(+iv[1], +iv[2]), b = Math.max(+iv[1], +iv[2])
    return [{ label: s, url: `https://plants.ensembl.org/Triticum_aestivum/Location/View?r=${chr}:${a}-${b}`,
      title: `View ${chr}:${a.toLocaleString()}-${b.toLocaleString()} in Ensembl Plants (IWGSC RefSeq v1.0)`, ncbi: null }]
  }
  const one = s.replace(/,/g, '').match(/^\s*(\d{6,})\s*$/)
  if (one && /^[1-7][ABD]$/.test(chr)) {
    const url = ensemblPlantsUrl(chr, +one[1], 50_000)
    return [{ label: s, url, title: `View ${chr}:${(+one[1]).toLocaleString()} in Ensembl Plants (IWGSC RefSeq v1.0)`, ncbi: null }]
  }
  const parts = s.split(/\s*(?:[,;/]|\s+-\s+|\s-|\s+and\s+|\s+~\s+|∼|\s{2,})\s*/).map((p) => p.trim()).filter(Boolean)
  const out: MarkerLink[] = []
  for (const p of parts) {
    const pair = p.match(/^((?:AX|wPt|IWB|IWA)-?\d+)-((?:AX|wPt|IWB|IWA)-?\d+)$/i)
      || p.match(/^(S?[1-7][ABD]_\d{5,})-(S?[1-7][ABD]_\d{5,})$/i)
      || p.match(/^([A-Za-z][\w.]*\d[\w.]*)-([A-Za-z][\w.]*\d[\w.]*)$/)
    for (const m of pair ? [pair[1], pair[2]] : [p]) {
      const t = m.replace(/[$*]+$/, '').trim()
      const pos = t.match(/^s?([1-7][ABD])_(\d{5,})$/i)
      if (pos) {
        const c = pos[1].toUpperCase(), bp = +pos[2]
        out.push({ label: m, url: ensemblPlantsUrl(c, bp, 5_000), title: `SNP at ${c}:${bp.toLocaleString()} - view in Ensembl Plants (RefSeq v1.0)`, ncbi: null })
        continue
      }
      const acc = t.replace(/\.\d+$/, '')
      if (isNucleotideAccession(t) && ok.has(acc)) {
        out.push({ label: m, url: ncbiNucleotideUrl(t), title: `Open ${t} in NCBI Nucleotide`, ncbi: null })
        continue
      }
      out.push({ label: m, url: null, title: '', ncbi: null })
    }
  }
  return out
}

/**
 * Link for a record's reference. A DOI anywhere in the field (a doi.org or publisher URL) becomes a clean
 * https://doi.org/ link - publisher URLs break, and a trailing "/" makes doi.org answer "DOI not found".
 * Another URL is kept with a trailing "/" removed. Text that is not a URL (a pasted title) and URLs on
 * retired hosts get a Google Scholar search for the citation instead of a broken link.
 */
// DOIs in the data that doi.org reports as unregistered (public/data/bad_dois.json).
const badDois = new Set<string>()
fetch(dataUrl(`bad_dois.json`)).then((r) => (r.ok ? r.json() : [])).then((a: string[]) => a.forEach((x) => badDois.add(x.toLowerCase()))).catch(() => {})

export function referenceUrl(doi?: string | null, reference?: string | null): string | null {
  const d = String(doi ?? '').trim().replace(/(10\.\d{4,9}\/)\s+/, '$1')
  const m = d.match(/10\.\d{4,9}\/[^\s?#&]+/)
  if (m) {
    let x = decodeURIComponent(m[0])
    x = x.replace(/(\/(full|abstract|pdf|epdf|html|meta|fulltext|full-text|summary))+\/?$/i, '').replace(/\.pdf$/i, '')
      .replace(/\/(tables|figures|figure|table)\/\d+$/i, '')
      .replace(/^(10\.1101\/[\d.]+)v\d+(\.[a-z-]+)?$/i, '$1')   // bioRxiv: 10.1101/2023.09.11.557217v1.full
      .replace(/[/.,;)]+$/, '')
    if (!badDois.has(x.toLowerCase())) return `https://doi.org/${x}`
    // a DOI that doi.org does not know (checked by scripts/check_dois.sh): fall back below
  }
  if (/^https?:\/\//i.test(d) && !/dl\.sciencesocieties\.org|crop\.scijournals\.org|\/\/doi\.org\//i.test(d)) return d.replace(/\/+$/, '')
  const q = String(reference ?? '').trim() || d
  return q ? `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}` : null
}

// ---- PGDD 2.0 (Plant Genome Duplication Database) ---------------------------------------------------
// Bread wheat there is genome "Triae": Chinese Spring RefSeq v1.1 genes on v1.0 coordinates, ids
// Triae_<RefSeq id>.<transcript>. scripts/build_pgdd_links.py stores the transcripts that are not .1.
export const PGDD = 'https://chibba.agtec.uga.edu'
/** Triticeae and rice genomes with precomputed collinearity against Triae in PGDD. */
export const PGDD_PARTNERS: [string, string][] = [
  ['Tritu', 'durum wheat (T. turgidum, AABB)'], ['Triur', 'T. urartu (A-genome donor)'],
  ['Trimo', 'einkorn (T. monococcum)'], ['Osat', 'rice'],
]
type PgddTable = { suffix: Record<string, number>; missing: string[] }
let pgddT: PgddTable | null = null
let pgddP: Promise<PgddTable> | null = null
export function loadPgdd(): Promise<PgddTable> {
  if (pgddT) return Promise.resolve(pgddT)
  pgddP ??= fetch(dataUrl(`expression/pgdd_triae.json`)).then((r) => r.json())
    .then((j) => (pgddT = j as PgddTable)).catch(() => (pgddT = { suffix: {}, missing: [] }))
  return pgddP
}
/** PGDD locus page of a RefSeq v1.1 gene (null when PGDD does not hold it). Call after loadPgdd(). */
export function pgddGeneUrl(id: string): string | null {
  if (!pgddT || pgddT.missing.includes(id)) return null
  return `${PGDD}/locus/gene/Triae_${id}.${pgddT.suffix[id] ?? 1}`
}
/** PGDD id (Triae_<RefSeq v1.1 id>.<transcript>) of a wheat gene id in v1.0 or v1.1 form; null when PGDD does not hold it. Call after loadPgdd(). */
export function pgddGeneId(id: string): string | null {
  const v11 = id.trim().replace(/^\((?:HC|LC)\)\s*/i, '').replace(/\.\d+$/, '').replace(/^(TraesCS(?:[1-7][ABD]|U))01G/i, '$102G')
  if (!pgddT || !/^TraesCS[1-7][ABD]02G\d{6}$/i.test(v11) || pgddT.missing.includes(v11)) return null
  return `Triae_${v11}.${pgddT.suffix[v11] ?? 1}`
}
export const pgddLocusUrl = (pgddId: string) => `${PGDD}/locus/gene/${encodeURIComponent(pgddId)}`

/** One collinear block holding the gene, as PGDD 2.0 /api/locus/blocks returns it. */
export type PgddBlock = {
  block_id: string; partner_species: string; partner_species_code: string; relation: string; family: string
  chr_b: string; start_b: number; end_b: number; anchors: number; score: number; orientation: string
  is_anchor: boolean; partner_gene: string | null
}
/** Microsynteny of the gene's neighbourhood, as PGDD 2.0 /api/locus/microsynteny returns it. */
export type PgddMicro = {
  centre: number; n_genomes_total: number; retention: number[]
  window: { gene: string; start: number; end: number }[]
  genomes: { code: string; species: string; relation: string; chr: string; orient: string; copies: number; cells: (string | null)[] }[]
}
const pgddCache = new Map<string, Promise<unknown>>()
function pgddJson<T>(path: string): Promise<T> {
  if (!pgddCache.has(path)) {
    const p = fetch(`${PGDD}${path}`).then((r) => { if (!r.ok) throw new Error(`PGDD ${r.status}`); return r.json() })
    p.catch(() => pgddCache.delete(path))
    pgddCache.set(path, p)
  }
  return pgddCache.get(path) as Promise<T>
}
export const pgddBlocks = (pgddId: string) =>
  pgddJson<{ blocks: PgddBlock[]; n_genomes: number }>(`/api/locus/blocks?gene=${encodeURIComponent(pgddId)}&per_page=200`)
export const pgddMicrosynteny = (pgddId: string, flank = 5) =>
  pgddJson<PgddMicro>(`/api/locus/microsynteny?gene=${encodeURIComponent(pgddId)}&flank=${flank}&max=20`)

export const pgddDotplotUrl = (partner: string) => `${PGDD}/dotplot-app/?sp1=Triae&sp2=${partner}`
export const pgddRiparianUrl = (partner: string) => `${PGDD}/riparian-app/?sp1=Triae&sp2=${partner}`
