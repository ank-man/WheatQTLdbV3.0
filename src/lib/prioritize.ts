import { TraitCategory } from './map'
import { CandidateEntry, ExprMeta, GeneExpr } from './expression'

/**
 * Transparent ranking of the genes inside a QTL interval. No hidden weights:
 * each gene gets one point per line of evidence, and every point is shown.
 *
 *   1. Expressed in a tissue where the trait is formed (group mean >= 2 TPM).
 *   2. Preferential to those tissues (their mean >= 2x every other group).
 *   3. Functional annotation (UniProt name, InterPro domains, GO process)
 *      matches the trait's biology (keyword list below).
 *   4. Proposed as a candidate gene by a study in WheatQTLdb.
 *
 * Tissues and keywords per trait are defaults chosen from what each trait is
 * about; the page lets a user change the tissues. This narrows a list for
 * follow-up; it is not evidence that a gene causes the QTL.
 */

export type Annotation = { name: string; symbol: string; domains: string; go: string; reviewed: boolean; acc: string }

type Rule = { tissues: string[]; keywords: RegExp; why: string }

const DISEASE = /\b(NB-ARC|disease resistance|resistance protein|receptor-like (?:protein )?kinase|receptor kinase|wall-associated (?:receptor )?kinase|WRKY|pathogenesis-related|chitinase|beta-1,3-glucanase|glucan endo-1,3|thaumatin|defensin|MLO|pleiotropic drug resistance|START domain)/i

export const TRAIT_RULES_EXPR: Partial<Record<TraitCategory, Rule>> = {
  'Yield': { tissues: ['spike', 'grain'], keywords: /\b(cytokinin|gibberellin|auxin|brassinosteroid|MADS|AP2|SPL|squamosa|cell wall invertase|expansin|starch|sucrose|CLAVATA|GW2|grain weight|grain width|grain length)/i, why: 'spike and grain set yield components' },
  'Grain morphology': { tissues: ['grain', 'spike'], keywords: /\b(expansin|cytokinin|brassinosteroid|GW2|grain weight|grain width|grain length|starch synthase|ADP-glucose|auxin)/i, why: 'grain size and shape are set in the developing grain' },
  'Quality traits': { tissues: ['grain'], keywords: /\b(gliadin|glutenin|prolamin|seed storage|puroindoline|starch|amylose|granule-bound|amylase|lipoxygenase|polyphenol oxidase|phytoene|carotenoid|protein disulfide|globulin|avenin)/i, why: 'end-use quality is set by grain storage products' },
  'Biofortification': { tissues: ['grain', 'root'], keywords: /\b(zinc transporter|zinc\/iron|iron transporter|metal transporter|metal ion transport|metal-nicotianamine|ZIP|NRAMP|YSL|yellow stripe|vacuolar iron|ferritin|nicotianamine|heavy metal-associated|HMA|phytase|selenium|selenate|sulfate transporter|iron-regulated|ferric reductase|NAC-B1|NAM-B1)/i, why: 'mineral uptake in roots and loading into grain' },
  'Nutrient use efficiency': { tissues: ['root', 'leaf'], keywords: /\b(nitrate|ammonium transporter|phosphate transporter|potassium transporter|inorganic phosphate|glutamine synthetase|glutamate synthase|nitrite reductase|nitrate reductase|NPF|PHT|HAK|SPX|asparagine)/i, why: 'uptake in roots and assimilation in leaves' },
  'Drought tolerance': { tissues: ['root', 'leaf'], keywords: /\b(dehydrin|LEA|late embryogenesis|abscisic|ABA|aquaporin|DREB|NAC|bZIP|MYB|proline|osmotin|trehalose|heat shock|stomat|wax|cuticle|cutin)/i, why: 'water uptake (root) and water loss (leaf)' },
  'Heat stress tolerance': { tissues: ['leaf', 'spike', 'grain'], keywords: /\b(heat shock|HSP|HSF|chaperone|DnaJ|ascorbate peroxidase|catalase|superoxide|thermotolerance|rubisco activase)/i, why: 'heat injures canopy, florets and grain fill' },
  'Salt tolerance': { tissues: ['root', 'leaf'], keywords: /\b(sodium|Na\+|HKT|SOS|NHX|cation|potassium|ion transporter|antiporter|H\+-ATPase|vacuolar|osmotic)/i, why: 'sodium exclusion in roots and leaves' },
  'Waterlogging tolerance': { tissues: ['root'], keywords: /\b(alcohol dehydrogenase|pyruvate decarboxylase|ethylene|ACC oxidase|ACC synthase|hypoxia|aerenchyma|ERF|hemoglobin|lactate dehydrogenase)/i, why: 'hypoxia responses in roots' },
  'Frost tolerance': { tissues: ['leaf', 'stem'], keywords: /\b(CBF|DREB|dehydrin|cold|COR|antifreeze|ice|vernalization|VRN|fatty acid desaturase)/i, why: 'freezing tolerance of leaves and crown' },
  'Pre-harvest sprouting': { tissues: ['grain'], keywords: /\b(dormancy|DOG1|abscisic|ABA|MFT|mother of FT|viviparous|VP1|gibberellin|alpha-amylase)/i, why: 'grain dormancy' },
  'Fungal resistance': { tissues: ['leaf', 'spike'], keywords: DISEASE, why: 'rusts, mildew and blotches on leaves; head blight on spikes' },
  'Bacterial resistance': { tissues: ['leaf', 'spike'], keywords: DISEASE, why: 'infection of leaves and spikes' },
  'Viral resistance': { tissues: ['leaf'], keywords: DISEASE, why: 'infection of leaves' },
  'Insect resistance': { tissues: ['leaf', 'stem'], keywords: /\b(protease inhibitor|jacalin|lectin|jasmon|lipoxygenase|terpene synthase|benzoxazin|NB-ARC|chitinase)/i, why: 'feeding on leaves and stems' },
  'Nematode resistance': { tissues: ['root'], keywords: DISEASE, why: 'nematodes infect roots' },
  'Developmental': { tissues: ['spike', 'leaf', 'stem'], keywords: /\b(MADS|flowering|FT|CONSTANS|pseudo-response regulator|PRR|vernalization|VRN|photoperiod|phytochrome|circadian|AP2|SPL|squamosa|gibberellin|DELLA)/i, why: 'flowering time is set in leaves (signal) and the shoot apex/spike' },
  'Plant morphology': { tissues: ['stem', 'leaf'], keywords: /\b(gibberellin|DELLA|GA20|GA2|brassinosteroid|auxin|strigolactone|TEOSINTE|TCP|tiller|height|cellulose)/i, why: 'height and architecture form in stem and leaves' },
  'Physiological traits': { tissues: ['leaf'], keywords: /\b(chlorophyll|photosystem|rubisco|light-harvesting|carbonic anhydrase|stomat|senescence|NAC|chloroplast)/i, why: 'photosynthesis and senescence in leaves' },
  'Herbicide tolerance': { tissues: ['leaf'], keywords: /\b(cytochrome P450|glutathione S-transferase|ABC transporter|acetolactate synthase|acetyl-CoA carboxylase|UDP-glycosyltransferase|photosystem II|D1)/i, why: 'herbicide uptake and detoxification in leaves' },
}

export const DEFAULT_RULE: Rule = { tissues: ['leaf', 'spike', 'grain'], keywords: /a^/, why: 'no trait-specific tissues defined' }

export function ruleFor(category?: string): Rule {
  return (category && TRAIT_RULES_EXPR[category as TraitCategory]) || DEFAULT_RULE
}

export type Evidence = { expressed: boolean; preferential: boolean; annotation: boolean; candidate: boolean; score: number; tissueTPM: number }

export function evidence(g: GeneExpr, meta: ExprMeta, tissues: string[], keywords: RegExp,
  annot?: Annotation, cand?: CandidateEntry[]): Evidence {
  const mean = (grp: string) => {
    let s = 0, n = 0
    meta.tissue_group.forEach((k, i) => { if (k === grp) { s += g.tpm[i]; n++ } })
    return n ? s / n : 0
  }
  const sel = tissues.length ? tissues : meta.groups
  const inT = Math.max(...sel.map(mean))
  const out = meta.groups.filter((x) => !sel.includes(x)).map(mean)
  const expressed = inT >= 2
  const preferential = expressed && out.length > 0 && inT >= 2 * Math.max(...out)
  const text = annot ? `${annot.name} ${annot.symbol} ${annot.domains} ${annot.go}` : ''
  const annotation = !!text && keywords.test(text)
  const candidate = !!cand?.length
  return { expressed, preferential, annotation, candidate, score: +expressed + +preferential + +annotation + +candidate, tissueTPM: Math.round(inT * 10) / 10 }
}

// Words that say nothing about which protein it is: a reported candidate
// described only by these ("catalytic domain") would match half the genome.
const GENERIC = new Set(['domain', 'domains', 'protein', 'proteins', 'family', 'catalytic', 'containing', 'like', 'putative',
  'superfamily', 'subunit', 'type', 'related', 'predicted', 'probable', 'uncharacterized', 'function', 'unknown', 'of', 'and',
  'the', 'in', 'with', 'gene', 'genes', 'repeat', 'region', 'terminal', 'n-terminal', 'c-terminal', 'motif', 'binding', 'site'])

const MAX_TIED = 4
/** Descriptions that matched too many genes equally (text -> number of genes), for the page to explain. */
export const ambiguous = new Map<string, number>()

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !GENERIC.has(w))

/**
 * The candidate gene(s) reported by the study for THIS QTL, matched to the
 * genes of the interval. A gene id matches exactly. A description ("malectin-like
 * domain; leucine-rich repeat") matches a gene when every distinctive word of one
 * of its terms occurs in the gene's UniProt name, InterPro domains or GO process.
 * Only genes with the most matching terms are kept, so a long description does
 * not mark every kinase in the interval.
 */
export function matchReported(reported: string, genes: GeneExpr[], annot: Map<string, Annotation>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const text = reported.trim()
  if (!text) return out
  const ids = new Set((text.match(/TraesCS[1-7ABDU]+0[12]G\d{6}/gi) ?? []).map((x) => x.toUpperCase().replace(/01G/, '02G')))
  genes.forEach((g) => { if (ids.has(g.id.toUpperCase())) out.set(g.id, ['gene id named by the study']) })
  const terms = text.split(/[;,|]|\band\b/i).map((t) => t.trim())
    .filter((t) => t && !/^TraesCS/i.test(t)).map((t) => ({ t, w: words(t) })).filter((x) => x.w.length > 0)
  if (!terms.length) return out
  const hits = new Map<string, string[]>()
  genes.forEach((g) => {
    const a = annot.get(g.id)
    if (!a) return
    const hay = ` ${words(`${a.name} ${a.symbol} ${a.domains} ${a.go}`).join(' ')} `
    const m = terms.filter((x) => x.w.every((w) => hay.includes(` ${w} `))).map((x) => x.t)
    if (m.length) hits.set(g.id, m)
  })
  // A term shared by many genes of the interval says little; weight each term by 1 / (genes it matches).
  const freq = new Map<string, number>()
  hits.forEach((m) => m.forEach((t) => freq.set(t, (freq.get(t) ?? 0) + 1)))
  const score = (m: string[]) => m.reduce((s, t) => s + 1 / (freq.get(t) ?? 1), 0)
  const top = Math.max(0, ...Array.from(hits.values()).map(score))
  const best = Array.from(hits.entries()).filter(([, m]) => score(m) >= top - 1e-9)
  // Five or more genes tied: the description does not single out a gene, so none is marked.
  if (best.length <= MAX_TIED) best.forEach(([id, m]) => { if (!out.has(id)) out.set(id, m) })
  else ambiguous.set(text, best.length)
  return out
}
