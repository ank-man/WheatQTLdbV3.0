#!/usr/bin/env python3
"""Putative candidate genes by position for every QTL / MetaQTL with a usable physical interval.

The genes inside the interval are ranked exactly as on the site's ranked-genes view (src/lib/prioritize.ts):
one point each for Expr (mean TPM >= 2 in the trait's tissue group), Pref (>= 2x every other group),
Func (UniProt/InterPro/GO annotation matches the trait's keywords) and Cand (proposed as a candidate gene by a
study in WheatQTLdb); ties broken first by function/candidate evidence (Func + Cand: what the gene is outweighs where it is expressed),
then TPM in the trait tissues, then position. The trait rules are read from
prioritize.ts itself so the two cannot drift. Genes with a score of at least MIN_SCORE are kept, top TOP.
These are computed suggestions for follow-up, not genes reported by the source study.

Output: public/data/putative_candidates.json
  {"genes": [gene id ...], "names": [short protein name ...],
   "records": {record_id: [[gene index, score, flags "EPFC" with '-' for missing], ...]}}
and public/data/putative_candidates.csv.gz (one row per record x gene) for download."""
import csv, gzip, json, re, sys, pathlib, subprocess
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from wheat_regions import LEN, record_region, ROOT
D = ROOT / 'public/data'
TOP, MIN_SCORE = 3, 2

subprocess.run('npx esbuild --bundle --platform=node --format=esm scripts/export_trait_categories.mts '
               '--outfile=scripts/.cache/etc.mjs --log-level=error && node scripts/.cache/etc.mjs',
               shell=True, check=True, cwd=ROOT)
cat = json.loads((ROOT / 'scripts/.cache/trait_category.json').read_text())

# ---- trait rules from prioritize.ts -------------------------------------------------------------------
ts = (ROOT / 'src/lib/prioritize.ts').read_text()
def js_re(src):
    return re.compile(src.replace('\\/', '/'), re.I)
consts = {m.group(1): js_re(m.group(2)) for m in re.finditer(r"const (\w+) = /(.+?)/i\s*$", ts, re.M)}
RULES = {}
for m in re.finditer(r"'([^']+)': \{ tissues: \[([^\]]*)\], keywords: (/.+?/i|\w+), why", ts):
    kw = m.group(3)
    RULES[m.group(1)] = ([t.strip(" '") for t in m.group(2).split(',') if t.strip()],
                         js_re(kw[1:-2]) if kw.startswith('/') else consts[kw])
assert len(RULES) >= 18, RULES.keys()
DEFAULT = (['leaf', 'spike', 'grain'], None)

meta = json.loads((D / 'expression/meta.json').read_text())
groups, tg = meta['groups'], meta['tissue_group']
idx = {g: [i for i, k in enumerate(tg) if k == g] for g in groups}
cand = set(json.loads((D / 'expression/candidates.json').read_text())['genes'])
genes, annot = {}, {}
for c in LEN:
    rows = json.loads((D / f'expression/{c}.json').read_text())
    an = json.loads((D / f'expression/annot/{c}.json').read_text())
    lst = []
    for r in rows:
        tpm = r[7:]
        gm = {g: sum(tpm[i] for i in idx[g]) / len(idx[g]) for g in groups}
        a = an.get(r[0])
        text = f'{a[0]} {a[1]} {a[2]} {a[3]}' if a else ''
        lst.append(((r[1] + r[2]) / 2, r[0], gm, text))
        annot[r[0]] = (a[0] if a else '')
    lst.sort()
    genes[c] = lst

import bisect
mids = {c: [g[0] for g in genes[c]] for c in genes}
def rank(c, lo, hi, category):
    tissues, kw = RULES.get(category, DEFAULT)
    out = []
    for mid, gid, gm, text in genes[c][bisect.bisect_left(mids[c], lo):bisect.bisect_left(mids[c], hi)]:
        inT = max(gm[t] for t in tissues)
        other = [gm[g] for g in groups if g not in tissues]
        e = inT >= 2
        p = e and bool(other) and inT >= 2 * max(other)
        f = bool(kw and text and kw.search(text))
        k = gid in cand
        s = e + p + f + k
        out.append((-s, -(f + k), -round(inT * 10) / 10, mid, gid, s, ('E' if e else '-') + ('P' if p else '-') + ('F' if f else '-') + ('C' if k else '-')))
    out.sort()
    return [(gid, s, fl) for _, _, _, _, gid, s, fl in out if s >= MIN_SCORE][:TOP]

gene_ix, recs, rows_csv = {}, {}, []
n_iv = 0
for name in ('qtl.csv', 'metaqtl.csv'):
    for r in csv.DictReader(open(D / name, newline='', encoding='utf-8')):
        g = record_region(r, D)
        if not g:
            continue
        n_iv += 1
        c, lo, hi = g
        top = rank(c, lo, hi, cat.get(r['id'], 'Other'))
        if not top:
            continue
        recs[r['id']] = [[gene_ix.setdefault(gid, len(gene_ix)), s, fl] for gid, s, fl in top]
        for i, (gid, s, fl) in enumerate(top, 1):
            rows_csv.append([r['id'], r.get('qtl_name') or r.get('mqtl_name') or '', r['chromosome'], lo, hi, cat.get(r['id'], ''), i, gid, s, fl, annot.get(gid, '')])
glist = sorted(gene_ix, key=gene_ix.get)
short = lambda s: re.sub(r'\s+', ' ', s.split(';')[0]).strip()[:70]
(D / 'putative_candidates.json').write_text(json.dumps({'genes': glist, 'names': [short(annot.get(x, '')) for x in glist], 'records': recs,
                                                       'top': TOP, 'min_score': MIN_SCORE}, separators=(',', ':')))
with gzip.open(D / 'putative_candidates.csv.gz', 'wt', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['record_id', 'qtl', 'chromosome', 'interval_start', 'interval_end', 'trait_category', 'rank', 'gene', 'score', 'evidence_EPFC', 'protein'])
    w.writerows(rows_csv)
print(f'{n_iv:,} intervals; {len(recs):,} with >=1 gene of score >= {MIN_SCORE}; {len(glist):,} distinct genes; '
      f'json {round((D / "putative_candidates.json").stat().st_size / 1024)} kB')
