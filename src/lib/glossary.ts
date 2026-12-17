// Single source of truth for genetics/statistics terminology used across the
// data tables (as column-header tooltips, via GlossaryHeader) and the FAQ
// page - so a term is defined once and reads identically everywhere it
// appears, rather than being paraphrased differently in each place.
export const GLOSSARY = {
  qtl: 'Quantitative Trait Locus (QTL): a chromosomal region containing genetic variation associated with a measurable trait, identified by linkage between molecular markers and phenotype in a segregating population (interval mapping).',
  mta: 'Marker–Trait Association (MTA): a marker (typically a SNP) statistically associated with a trait via genome-wide association study (GWAS), rather than interval mapping in a bi-parental population. WheatQTLdb records QTL and MTA together.',
  metaqtl: 'MetaQTL: a consensus interval derived by projecting and clustering overlapping QTL from multiple independent studies onto a common map, narrowing the likely causal region shared across studies.',
  putative_candidate: 'Putative candidate genes (by position): the top-ranked genes inside the QTL\'s physical interval (RefSeq v1.0), computed by WheatQTLdb, not reported by the study. One point each for E expressed in the tissues where the trait is formed, P preferentially expressed there, F protein annotation matches the trait, C proposed as a candidate gene by another study; genes scoring at least 2 of 4 are shown, best first. Click a gene for its card; the full ranking is behind the Genes button.',
  hotspot: 'QTL hotspot: a run of 2-Mb windows (IWGSC RefSeq v1.0) in which significantly more independent studies map QTL than expected when each study\'s loci are placed at random (permutation test, Benjamini-Hochberg q < 0.01).',
  epistatic: 'Epistatic QTL: a pair of loci whose combined effect on a trait deviates from the sum of their individual (additive) effects, detected by two-locus interaction analysis.',
  trait: 'Trait: the phenotype under genetic study (e.g. grain yield, drought tolerance, grain protein content), as reported by the original publication.',
  parameter: 'Parameter: the specific measurement or sub-trait scored (e.g. "1000-grain weight", "days to heading") underlying the broader trait category.',
  chromosome: 'Chromosome: one of the 21 hexaploid bread wheat chromosomes - 7 homoeologous groups × the A/B/D subgenomes - written e.g. "3B".',
  position_interval: 'Position / Interval: the locus’ map location, reported either as a genetic distance in centimorgans (cM, from a linkage map) or a physical position in base pairs (bp, on the IWGSC RefSeq v1.0 assembly), depending on what the original study reported. A single value is a point position; two values in parentheses give the flanking interval.',
  associated_markers: 'Associated markers: the molecular marker(s) (SNP, SSR, DArT, etc.) flanking or most closely linked to the locus.',
  pve: 'PVE / R² (Phenotypic Variance Explained): the percentage of total phenotypic variation in the trait attributable to this locus, as estimated by the mapping model - a measure of effect size, not statistical significance.',
  lod: 'LOD score (Logarithm of Odds): a statistical measure of the strength of linkage evidence between a marker and a trait at a given map position. Higher values indicate stronger evidence for a QTL there; most studies use a threshold (often ~3) to declare significance.',
  candidate_gene: 'Candidate gene: a gene proposed by the original study as the likely causal gene underlying the locus, based on its position, annotated function, or expression pattern - not necessarily functionally validated.',
  expression: 'Expression: opens the developmental expression (32 tissues, Ramírez-González et al. 2018) of every gene inside this record\'s physical interval on IWGSC RefSeq v1.0. Offered only for base-pair or Mb intervals up to 30 Mb; a single position is widened to ±1 Mb.',
  gene_expression: 'Expression: the developmental expression of this gene model in 32 tissues (Ramírez-González et al. 2018). Offered for IWGSC RefSeq v1.1 ids (02G) and v1.0 ids (01G, matched by number); RefSeq v2.1 (03G) and low-confidence ids are not mapped.',
  method: 'Method: the statistical mapping approach used in the original study (e.g. composite interval mapping, inclusive composite interval mapping, or GWAS).',
  cross: 'Cross: the parental combination used to generate the mapping population (e.g. "Parent A × Parent B").',
  population: 'Mapping population: the segregating population used to map the locus (e.g. RIL: recombinant inbred line, DH: doubled haploid, F2), derived from the listed cross; population size in parentheses where reported.',
} as const

export type GlossaryTerm = keyof typeof GLOSSARY
