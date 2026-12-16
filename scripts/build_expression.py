#!/usr/bin/env python3
"""Gene expression across wheat development for the website (public/data/expression/).

Source (used as published, not re-quantified)
  Ramirez-Gonzalez RH et al. (2018) The transcriptional landscape of polyploid wheat. Science 361:eaar6089.
  doi:10.1126/science.aar6089. Developmental time course of cv. Azhurnaya, 209 RNA-seq samples (ENA PRJEB25639),
  TPM per gene on the IWGSC RefSeq v1.1 gene models (TraesCS...02G...), as distributed by the Wheat Expression
  Browser (expVIP, www.wheat-expression.com) "Development" study.
Gene coordinates
  Ensembl Plants release 63 GFF3 for Triticum aestivum: IWGSC RefSeq v1.0 assembly (GCA_900519105.1), RefSeq v1.1
  annotation. High-confidence protein-coding genes only. These are the coordinates the website's map and its
  Ensembl Plants links use.

Inputs are read from ../PolyploidQTLome (override with PQ=/path):
  data/expression/atlas/wheat_Development_tpm.tsv.gz, data/expression/atlas/wheat_samples.tsv,
  data/genomes/wheat/Triticum_aestivum.IWGSC.63.chromosome.<chr>.gff3.gz

Per gene: mean TPM in each of 32 tissues (replicates and stages of one tissue averaged), max, expressed (max >= 1 TPM),
tau (Yanai et al. 2005, on log2(TPM+1) over tissues), peak tissue group, and a grain-preferential call (highest in
grain and >= 2x every other tissue group).

Checks (the script stops if one fails): every TPM column maps to a sample with a tissue; every sample of the metadata
is present; >= 95% of high-confidence genes have expression; TPM columns sum to ~1e6 over all genes; tissue-group
means agree with the independent PolyploidQTLome step-13 table when it is present.

Outputs
  meta.json            tissues, groups, samples per tissue, source and checks
  <chr>.json           [[gene, start, end, strand, tau x100, peak group (-1 none), grain-pref 0/1, tpm x 32], ...]
  ../downloads? no:    public/data/gene_expression_development.csv.gz (all values, for the Downloads page)
"""
import gzip, json, os, re, sys
from pathlib import Path
import numpy as np, pandas as pd

ROOT = Path(__file__).resolve().parent.parent
PQ = Path(os.environ.get('PQ', ROOT.parent / 'PolyploidQTLome'))
ATLAS = PQ / 'data/expression/atlas/wheat_Development_tpm.tsv.gz'
SAMPLES = PQ / 'data/expression/atlas/wheat_samples.tsv'
GFF = PQ / 'data/genomes/wheat/Triticum_aestivum.IWGSC.63.chromosome.{}.gff3.gz'
OUT = ROOT / 'public/data/expression'
CHRS = [f'{i}{g}' for i in range(1, 8) for g in 'ABD']

# Display order: tissue groups, and tissues within a group roughly in developmental order.
GROUPS = ['root', 'stem', 'leaf', 'spike', 'grain']
ORDER = {
    'root': ['radicle', 'root', 'axillary roots', 'root apical meristem'],
    'stem': ['stem axis', 'shoot apical meristem', 'shoot axis', 'internode', 'peduncle'],
    'leaf': ['coleoptile', 'first leaf sheath', 'first leaf blade', 'third leaf sheath', 'third leaf blade',
             'fifth leaf sheath', 'fifth leaf blade', 'flag leaf sheath', 'flag leaf blade', 'leaf ligule'],
    'spike': ['inflorescence', 'spikelet', 'awn', 'glume', 'lemma', 'anther', 'ovary;stigma'],
    'grain': ['kernel', 'kernel (soft dough)', 'kernel (hard dough)', 'kernel (hard)', 'endosperm', 'embryo proper'],
}
LABEL = {'ovary;stigma': 'ovary + stigma'}


def fail(msg):
    sys.exit(f'CHECK FAILED: {msg}')


def rnd(x):
    return float(round(x, 1)) if x < 10 else int(round(x))


def main():
    for p in (ATLAS, SAMPLES):
        if not p.exists():
            fail(f'missing input {p}')
    meta = pd.read_csv(SAMPLES, sep='\t')
    meta['sample'] = meta.sample_alias.str.split(':').str[-1]
    meta['tissue'] = (meta.tissue_type.str.strip().str.lower()
                      .str.replace(r' \(senescence\)| night.*', '', regex=True))
    T = pd.read_csv(ATLAS, sep='\t', index_col=0)
    m = meta.set_index('sample').reindex(T.columns)
    if m.tissue.isna().any():
        fail(f'{int(m.tissue.isna().sum())} TPM columns have no sample metadata')
    if set(meta['sample']) - set(T.columns):
        fail(f'samples in metadata but not in TPM table: {sorted(set(meta["sample"]) - set(T.columns))[:5]}')
    tissues = [t for g in GROUPS for t in ORDER[g]]
    if set(m.tissue) != set(tissues):
        fail(f'tissue list differs from ORDER: {set(m.tissue) ^ set(tissues)}')
    colsum = T.sum(axis=0)
    if not ((colsum > 0.9e6) & (colsum < 1.1e6)).all():
        fail('TPM columns do not sum to ~1e6 - not a TPM table?')

    # gene coordinates (HC protein-coding)
    genes = []
    for c in CHRS:
        with gzip.open(str(GFF).format(c), 'rt') as fh:
            for line in fh:
                f = line.split('\t')
                if len(f) < 9 or f[2] != 'gene' or 'biotype=protein_coding' not in f[8] or 'high_conf' not in f[8]:
                    continue
                gid = re.search(r'gene_id=([^;\n]+)', f[8]).group(1)
                genes.append((gid, c, int(f[3]), int(f[4]), f[6]))
    G = pd.DataFrame(genes, columns=['gene', 'chromosome', 'start', 'end', 'strand']).set_index('gene')
    tis = T.T.groupby(m.tissue.values).mean().T[tissues]
    n_samples = m.tissue.value_counts().reindex(tissues).astype(int)
    shared = G.index.intersection(tis.index)
    cover = len(shared) / len(G)
    if cover < 0.95:
        fail(f'only {cover:.1%} of HC genes have expression')
    G, X = G.loc[shared], tis.loc[shared]

    group_of = np.array([g for g in GROUPS for _ in ORDER[g]])
    grp = pd.DataFrame({g: X.loc[:, group_of == g].mean(axis=1) for g in GROUPS})
    mx = X.max(axis=1)
    expressed = mx >= 1
    L = np.log2(X.values + 1)
    lmax = L.max(axis=1, keepdims=True)
    with np.errstate(invalid='ignore', divide='ignore'):
        tau = np.where(lmax[:, 0] > 0, (1 - L / lmax).sum(axis=1) / (L.shape[1] - 1), np.nan)
    peak = np.where(expressed, grp.values.argmax(axis=1), -1)
    others = np.delete(grp.values, GROUPS.index('grain'), axis=1).max(axis=1)
    grain_pref = expressed.values & (peak == GROUPS.index('grain')) & (grp['grain'].values >= 2 * others)

    # cross-check against the independent pipeline (same source, different code)
    check = {}
    ind = PQ / 'results/gene_expression.tsv.gz'
    if ind.exists():
        P = pd.read_csv(ind, sep='\t')
        P = P[P.species == 'wheat'].set_index('gene_id')
        common = P.index.intersection(grp.index)
        pq_names = {'root': 'tpm_root', 'stem': 'tpm_stem', 'leaf': 'tpm_leaf', 'spike': 'tpm_flower', 'grain': 'tpm_seed'}
        for g, col in pq_names.items():
            r = np.corrcoef(np.log2(grp.loc[common, g] + 1), np.log2(P.loc[common, col] + 1))[0, 1]
            check[g] = round(float(r), 4)
        if min(check.values()) < 0.99:
            fail(f'tissue-group means disagree with PolyploidQTLome: {check}')

    OUT.mkdir(parents=True, exist_ok=True)
    for c in CHRS:
        idx = G.index[G.chromosome == c]
        sub = G.loc[idx].sort_values('start')
        rows = []
        for gid, r in sub.iterrows():
            i = X.index.get_loc(gid)
            t = tau[i]
            rows.append([gid, int(r.start), int(r.end), r.strand,
                         -1 if np.isnan(t) else int(round(t * 100)), int(peak[i]), int(grain_pref[i]),
                         *[rnd(v) for v in X.values[i]]])
        (OUT / f'{c}.json').write_text(json.dumps(rows, separators=(',', ':')))

    info = {
        'tissues': [LABEL.get(t, t) for t in tissues],
        'tissue_group': list(group_of),
        'groups': GROUPS,
        'samples_per_tissue': n_samples.tolist(),
        'n_samples': int(len(T.columns)),
        'n_genes': int(len(G)),
        'n_expressed': int(expressed.sum()),
        'n_grain_preferential': int(grain_pref.sum()),
        'assembly': 'IWGSC RefSeq v1.0 (GCA_900519105.1), RefSeq v1.1 gene models, Ensembl Plants release 63',
        'source': 'Ramirez-Gonzalez RH et al. (2018) The transcriptional landscape of polyploid wheat. Science 361:eaar6089',
        'doi': 'https://doi.org/10.1126/science.aar6089',
        'project': 'PRJEB25639',
        'browser': 'http://www.wheat-expression.com/',
        'checks': {'hc_genes_with_expression': round(cover, 4), 'agreement_with_polyploidqtlome_r': check},
    }
    (OUT / 'meta.json').write_text(json.dumps(info, indent=1))

    dl = G.join(X.round(2)).join(pd.DataFrame({'tau': np.round(tau, 3), 'peak_group': [GROUPS[p] if p >= 0 else '' for p in peak],
                                                  'grain_preferential': grain_pref.astype(int)}, index=G.index))
    dl.index.name = 'gene_id'
    dl.to_csv(ROOT / 'public/data/gene_expression_development.csv.gz', compression='gzip')
    print(f"{len(G):,} HC genes ({cover:.1%} of HC) x {len(tissues)} tissues from {len(T.columns)} samples; "
          f"{int(expressed.sum()):,} expressed, {int(grain_pref.sum()):,} grain-preferential; check r={check}")


if __name__ == '__main__':
    main()
