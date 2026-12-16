#!/usr/bin/env python3
"""Genes per QTL / MetaQTL interval (public/data/expression/interval_counts.json), shown on the "Genes"
button. Interval rules are the same as recordRegion() in src/lib/expression.ts: a bp or Mb interval in the
position field, else in the markers field; a single position widened to +/- 1 Mb; rejected if past the end of
the chromosome on RefSeq v1.0 or wider than 30 Mb. A gene is inside when its midpoint is.
Output: {record_id: [genes, expressed (max >= 1 TPM), reported candidate genes]}"""
import csv, json, re, bisect, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'public/data'
LEN = {}
_ts = (ROOT / 'src/lib/assemblies.ts').read_text()
_block = re.search(r"'IWGSC RefSeq v1\.0':\s*\{.*?lengths:\s*\{(.*?)\}", _ts, re.S).group(1)
for m in re.finditer(r"'([1-7][ABD])':\s*(\d+)", _block):
    LEN[m.group(1)] = int(m.group(2))
assert len(LEN) == 21, LEN
cand = set(json.loads((D / 'expression/candidates.json').read_text())['genes'])
genes = {}
for c in LEN:
    rows = json.loads((D / f'expression/{c}.json').read_text())
    mids = sorted(((r[1] + r[2]) / 2, max(r[7:]) >= 1, r[0] in cand) for r in rows)
    genes[c] = ([m[0] for m in mids], mids)

def pf(x):
    # JavaScript parseFloat: the leading number of the string ("758.04759.75" -> 758.04759)
    return float(re.match(r'\d*\.?\d+|\d+', x).group(0))


def region(chrom, *fields):
    c = (chrom or '').upper().replace('CHR', '').strip()
    if c not in LEN:
        return None
    for raw in fields:
        s = (raw or '').replace(',', '').strip()
        if not s:
            continue
        mb = re.match(r'^[~≈\s]*([\d.]+)\s*(?:[-–]\s*([\d.]+))?\s*mb$', s, re.I)
        bp = re.match(r'^[~≈\s]*(\d{5,})\s*(?:[-–~]\s*(\d{5,}))?\s*(?:bp)?$', s, re.I)
        if mb:
            a = pf(mb.group(1)) * 1e6; b = pf(mb.group(2)) * 1e6 if mb.group(2) else None
        elif bp:
            a = float(bp.group(1)); b = float(bp.group(2)) if bp.group(2) else None
        else:
            continue
        lo, hi = (a - 1e6, a + 1e6) if b is None else (min(a, b), max(a, b))
        if max(a, b or a) > LEN[c] or hi - lo > 30e6:
            return None
        return c, max(0, round(lo)), round(hi)
    return None

out = {}
for name, idcol, fields in [('qtl.csv', 'id', ('position_interval', 'associated_markers')),
                            ('metaqtl.csv', 'id', ('position_interval', 'associated_markers'))]:
    for r in csv.DictReader(open(D / name, newline='', encoding='utf-8')):
        g = region(r['chromosome'], *(r[f] for f in fields))
        if not g:
            continue
        c, lo, hi = g
        xs, mids = genes[c]
        sub = mids[bisect.bisect_left(xs, lo):bisect.bisect_left(xs, hi)]
        out[r[idcol]] = [len(sub), sum(m[1] for m in sub), sum(m[2] for m in sub)]
(D / 'expression/interval_counts.json').write_text(json.dumps(out, separators=(',', ':')))
vals = [v[0] for v in out.values()]
print(f'{len(out):,} intervals; median {sorted(vals)[len(vals)//2]} genes; {sum(v == 0 for v in vals):,} with none')
