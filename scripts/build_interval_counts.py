#!/usr/bin/env python3
"""Genes per QTL / MetaQTL interval (public/data/expression/interval_counts.json), shown on the "Genes"
button. Interval rules are the same as recordRegion() in src/lib/expression.ts: a bp or Mb interval in the
position field, else in the markers field; a single position widened to +/- 1 Mb; rejected if past the end of
the chromosome on RefSeq v1.0 or wider than 30 Mb; fields whose numbers are marker IDs for that study are
skipped (wheat_regions.id_fields, public/data/position_flags.json). The site shows the button only for ids here. A gene is inside when its midpoint is.
Output: {record_id: [genes, expressed (max >= 1 TPM), reported candidate genes]}"""
import csv, json, re, bisect, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'public/data'
from wheat_regions import LEN, region, record_region
cand = set(json.loads((D / 'expression/candidates.json').read_text())['genes'])
genes = {}
for c in LEN:
    rows = json.loads((D / f'expression/{c}.json').read_text())
    mids = sorted(((r[1] + r[2]) / 2, max(r[7:]) >= 1, r[0] in cand) for r in rows)
    genes[c] = ([m[0] for m in mids], mids)

out = {}
for name, idcol, fields in [('qtl.csv', 'id', ('position_interval', 'associated_markers')),
                            ('metaqtl.csv', 'id', ('position_interval', 'associated_markers'))]:
    for r in csv.DictReader(open(D / name, newline='', encoding='utf-8')):
        g = record_region(r, D)
        if not g:
            continue
        c, lo, hi = g
        xs, mids = genes[c]
        sub = mids[bisect.bisect_left(xs, lo):bisect.bisect_left(xs, hi)]
        out[r[idcol]] = [len(sub), sum(m[1] for m in sub), sum(m[2] for m in sub)]
(D / 'expression/interval_counts.json').write_text(json.dumps(out, separators=(',', ':')))
vals = [v[0] for v in out.values()]
print(f'{len(out):,} intervals; median {sorted(vals)[len(vals)//2]} genes; {sum(v == 0 for v in vals):,} with none')
