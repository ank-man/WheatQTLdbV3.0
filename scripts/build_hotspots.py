#!/usr/bin/env python3
"""Genomic hotspots of wheat QTL: 2-Mb windows on IWGSC RefSeq v1.0 where more independent studies map QTL
than chance would give. Same method as CottonQTLome (analysis/hotspot_analysis.py there).

- Placement: every QTL/MTA record with a physical interval (rules of src/lib/expression.ts recordRegion,
  shared through wheat_regions.py) and at most 20 Mb wide is placed at the interval midpoint.
- Study = the paper (DOI, else reference text). A study counts once per window, however many records it has.
- Null: each study keeps its number of occupied windows, placed uniformly at random over the genome
  (N_PERM permutations, fixed seed); the empirical p of a window is its observed study count against the
  pooled null distribution, Benjamini-Hochberg q over all windows; significant = q < FDR.
- Adjacent significant windows on a chromosome merge into one hotspot.
Outputs: public/data/hotspots.csv, public/data/hotspot_windows.csv, public/data/hotspots_summary.json
Needs scripts/.cache/trait_category.json (scripts/export_trait_categories.mts; run automatically)."""
import csv, json, re, subprocess, sys, pathlib, collections
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from wheat_regions import LEN, record_region, ROOT

WINDOW = 2_000_000
MAX_SPAN = 20_000_000
N_PERM = 1000
FDR = 0.01
RNG = np.random.default_rng(20261216)
D = ROOT / 'public/data'
CHRS = [f'{i}{g}' for i in range(1, 8) for g in 'ABD']

subprocess.run('npx esbuild --bundle --platform=node --format=esm scripts/export_trait_categories.mts '
               '--outfile=scripts/.cache/etc.mjs --log-level=error && node scripts/.cache/etc.mjs',
               shell=True, check=True, cwd=ROOT)
cat = json.loads((ROOT / 'scripts/.cache/trait_category.json').read_text())


def study_of(r):
    d = (r.get('doi') or '').strip().lower()
    m = re.search(r'10\.\d{4,9}/[^\s?#&]+', d)
    if m:
        return m.group(0).rstrip('/.')
    return (r.get('reference') or d or r['id']).strip().lower()[:120]


GENE = re.compile(r'TraesCS(?:[1-7][ABD]|U)0[123]G\d{6}', re.I)
recs = []
for r in csv.DictReader(open(D / 'qtl.csv', newline='', encoding='utf-8')):
    g = record_region(r, D)
    if not g:
        continue
    c, lo, hi = g
    if hi - lo > MAX_SPAN:
        continue
    mid = (lo + hi) / 2
    recs.append({'id': r['id'], 'chr': c, 'mid': mid, 'study': study_of(r), 'cat': cat.get(r['id'], 'Other'),
                 'trait': (r['parameter'] or r['trait']).strip(), 'name': (r['qtl_name'] or '').strip(),
                 'genes': GENE.findall(r['candidate_gene'] or ''), 'species': (r['species'] or '').strip(),
                 'ref': (r['reference'] or '').strip()})
print(f'{len(recs):,} records placed from {len({x["study"] for x in recs}):,} studies')

offset, n_win = {}, 0
for c in CHRS:
    offset[c] = n_win
    n_win += -(-LEN[c] // WINDOW)
for x in recs:
    x['gw'] = offset[x['chr']] + int(x['mid'] // WINDOW)

occ = {(x['study'], x['gw']) for x in recs}
obs = np.bincount([g for _, g in occ], minlength=n_win)
k = np.array([n for _, n in sorted(collections.Counter(s for s, _ in occ).items())])  # sorted: same draws every run
null = np.zeros((N_PERM, n_win), dtype=np.int32)
for i in range(N_PERM):
    for ks in k:
        null[i, RNG.choice(n_win, ks, replace=False)] += 1
pooled = np.sort(null.ravel())
p = (len(pooled) - np.searchsorted(pooled, obs, side='left') + 1) / (len(pooled) + 1)
order = np.argsort(p)
q = np.empty(n_win)
q[order] = np.minimum.accumulate((p[order] * n_win / np.arange(1, n_win + 1))[::-1])[::-1]
q = np.minimum(q, 1)
sig = q < FDR
thr = int(obs[sig].min()) if sig.any() else None

expr = {c: json.loads((D / f'expression/{c}.json').read_text()) for c in CHRS}
cand = set(json.loads((D / 'expression/candidates.json').read_text())['genes'])
by_win = collections.defaultdict(list)
for x in recs:
    by_win[x['gw']].append(x)
wins = []
for c in CHRS:
    for j in range(-(-LEN[c] // WINDOW)):
        gw = offset[c] + j
        rs = by_win.get(gw, [])
        wins.append({'chromosome': c, 'start': j * WINDOW, 'end': min((j + 1) * WINDOW, LEN[c]), 'gw': gw,
                     'n_studies': int(obs[gw]), 'n_records': len(rs), 'n_traits': len({x['trait'] for x in rs}),
                     'q': float(q[gw]), 'significant': bool(sig[gw])})
with open(D / 'hotspot_windows.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, ['chromosome', 'start', 'end', 'n_studies', 'n_records', 'n_traits', 'q', 'significant'],
                       extrasaction='ignore')
    w.writeheader()
    for x in wins:
        w.writerow({**x, 'q': f'{x["q"]:.3g}'})

hs, block = [], []
def close(block):
    if not block:
        return
    rs = [x for b in block for x in by_win.get(b['gw'], [])]
    tc = collections.Counter(t for _, t in sorted({(x['study'], x['trait']) for x in rs if x['trait']}))  # sorted: stable ties
    cc = collections.Counter(c for _, c in sorted({(x['study'], x['cat']) for x in rs if x['cat'] != 'Other'}))
    c0 = block[0]['chromosome']
    gc = collections.Counter(g for x in rs for g in {g.upper().replace('TRAESCS', 'TraesCS') for g in x['genes']}
                             if g[7:9].upper() == c0)   # a candidate on another chromosome is a curation slip
    lo, hi = block[0]['start'], block[-1]['end']
    inside = [r for r in expr[c0] if lo <= (r[1] + r[2]) / 2 < hi]
    names = list(dict.fromkeys(x['name'] for x in sorted(rs, key=lambda r: r['id']) if re.match(r'^Q[A-Za-z]', x['name'])))
    hs.append({'chromosome': block[0]['chromosome'], 'start': block[0]['start'], 'end': block[-1]['end'],
               'size_mb': round((block[-1]['end'] - block[0]['start']) / 1e6, 1),
               'n_genes': len(inside), 'n_expressed': sum(max(r[7:]) >= 1 for r in inside),
               'n_grain_pref': sum(r[6] == 1 for r in inside), 'n_reported_candidates': sum(r[0] in cand for r in inside),
               'n_studies': len({x['study'] for x in rs}), 'peak_window_studies': max(b['n_studies'] for b in block),
               'min_q': min(b['q'] for b in block), 'n_records': len(rs),
               'n_traits': len({x['trait'] for x in rs if x['trait']}), 'n_categories': len(cc),
               'dominant_category': cc.most_common(1)[0][0] if cc else '',
               'trait_categories': '; '.join(f'{t} ({n})' for t, n in cc.most_common()),
               'top_traits': '; '.join(f'{t} ({n})' for t, n in tc.most_common(6)),
               'example_qtl': '; '.join(names[:8]),
               'recurrent_candidate_genes': '; '.join(f'{g} ({n})' for g, n in gc.most_common(6) if n >= 2),
               'species': '; '.join(sorted({x['species'] for x in rs if x['species']}))[:200]})
prev = None
for x in wins:
    if x['significant'] and prev is not None and prev['significant'] and prev['chromosome'] == x['chromosome']:
        block.append(x)
    else:
        close(block)
        block = [x] if x['significant'] else []
    prev = x
close(block)
hs.sort(key=lambda h: (-h['peak_window_studies'], -h['n_studies']))
for i, h in enumerate(hs):
    h['hotspot_id'] = f'WHS{i + 1:03d}'
cols = ['hotspot_id', 'chromosome', 'start', 'end', 'size_mb', 'n_genes', 'n_expressed', 'n_grain_pref', 'n_reported_candidates', 'n_studies', 'peak_window_studies', 'min_q', 'n_records',
        'n_traits', 'n_categories', 'dominant_category', 'trait_categories', 'top_traits', 'example_qtl',
        'recurrent_candidate_genes', 'species']
with open(D / 'hotspots.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, cols)
    w.writeheader()
    for h in hs:
        w.writerow({**h, 'min_q': f'{h["min_q"]:.2g}'})
in_hs = sum(1 for x in recs if sig[x['gw']])
summary = {'window_mb': WINDOW / 1e6, 'n_windows': n_win, 'n_perm': N_PERM, 'fdr': FDR, 'threshold_studies': thr,
           'records_placed': len(recs), 'studies_placed': len({x['study'] for x in recs}),
           'n_sig_windows': int(sig.sum()), 'n_hotspots': len(hs),
           'genome_fraction': round(float(sum(x['end'] - x['start'] for x in wins if x['significant']) / sum(LEN.values())), 4),
           'fraction_records_in_hotspots': round(in_hs / len(recs), 3),
           'null_mean': round(float(null.mean()), 3), 'null_p99': float(np.percentile(null, 99)),
           'by_subgenome': {g: sum(h['chromosome'][1] == g for h in hs) for g in 'ABD'}}
(D / 'hotspots_summary.json').write_text(json.dumps(summary, indent=1))
print(json.dumps(summary))
for h in hs[:10]:
    print(h['hotspot_id'], h['chromosome'], round(h['start'] / 1e6), round(h['end'] / 1e6), h['n_studies'], h['peak_window_studies'],
          h['dominant_category'], '|', h['top_traits'][:80], '|', h['recurrent_candidate_genes'][:60])

# ---- genome landscape (Map page): 10-Mb bins per chromosome -----------------------------------------
BIN = 10_000_000
land = {'bin_mb': BIN / 1e6, 'chromosomes': {}, 'categories': [], 'hotspots': [[h['hotspot_id'], h['chromosome'], h['start'], h['end']] for h in hs]}
cats = [c for c, _ in collections.Counter(x['cat'] for x in recs).most_common()]
land['categories'] = cats
for c in CHRS:
    nb = -(-LEN[c] // BIN)
    genes = [0] * nb; gp = [0] * nb
    for r in expr[c]:
        b = min(nb - 1, int(((r[1] + r[2]) / 2) // BIN))
        genes[b] += 1; gp[b] += r[6] == 1
    st = {k: [set() for _ in range(nb)] for k in ['all'] + cats}
    rc = {k: [0] * nb for k in ['all'] + cats}
    for x in recs:
        if x['chr'] != c:
            continue
        b = min(nb - 1, int(x['mid'] // BIN))
        for k in ('all', x['cat']):
            st[k][b].add(x['study']); rc[k][b] += 1
    land['chromosomes'][c] = {'length': LEN[c], 'genes': genes, 'grain_pref': gp,
                              'studies': {k: [len(s) for s in v] for k, v in st.items()},
                              'records': rc}
(D / 'landscape.json').write_text(json.dumps(land, separators=(',', ':')))
print('landscape.json', round((D / 'landscape.json').stat().st_size / 1024), 'kB')
