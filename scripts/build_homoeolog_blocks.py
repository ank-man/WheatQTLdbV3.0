#!/usr/bin/env python3
"""Collinear homoeologous blocks between the A, B and D subgenomes, for the circos view.

Source: Ensembl Compara 116 (Ensembl Plants 63) homologies, homology_type homoeolog_one2one (data_raw/annotation/,
not in git). Gene positions: RefSeq v1.1 HC genes on v1.0 coordinates (public/data/expression/<chr>.json).
Pairs between two chromosomes are sorted along the first chromosome and chained while the partner stays within
MAX_GAP of the previous partner position and the step along the first chromosome is <= MAX_GAP; chains of at least
MIN_GENES pairs become blocks. Orientation is the sign of the rank correlation inside the block.
Output: public/data/homoeolog_blocks.json [[chr1, start1, end1, chr2, start2, end2, n_genes, orient], ...]"""
import csv, gzip, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from wheat_regions import LEN, ROOT
D = ROOT / 'public/data'
MAX_GAP, MIN_GENES = 3_000_000, 8
pos = {}
for c in LEN:
    for r in json.loads((D / f'expression/{c}.json').read_text()):
        pos[r[0]] = (c, (r[1] + r[2]) // 2)
pairs = {}
with gzip.open(ROOT / 'data_raw/annotation/Compara.116.protein_default.homologies.tsv.gz', 'rt') as fh:
    for r in csv.DictReader(fh, delimiter='\t'):
        if r['homology_type'] != 'homoeolog_one2one':
            continue
        a, b = pos.get(r['gene_stable_id']), pos.get(r['homology_gene_stable_id'])
        if not a or not b or a[0] == b[0]:
            continue
        if a[0] > b[0]:
            a, b = b, a
        pairs.setdefault((a[0], b[0]), set()).add((a[1], b[1]))
blocks = []
for (c1, c2), ps in sorted(pairs.items()):
    ps = sorted(ps)
    used = [False] * len(ps)
    for i in range(len(ps)):
        if used[i]:
            continue
        chain = [ps[i]]; used[i] = True
        for j in range(i + 1, len(ps)):
            if used[j]:
                continue
            x, y = ps[j]
            if x - chain[-1][0] > MAX_GAP:
                break
            if abs(y - chain[-1][1]) <= MAX_GAP:
                chain.append(ps[j]); used[j] = True
        if len(chain) >= MIN_GENES:
            xs = [p[0] for p in chain]; ys = [p[1] for p in chain]
            n = len(chain)
            rx = {v: k for k, v in enumerate(sorted(xs))}; ry = {v: k for k, v in enumerate(sorted(ys))}
            m = (n - 1) / 2
            cov = sum((rx[x] - m) * (ry[y] - m) for x, y in chain)
            blocks.append([c1, min(xs), max(xs), c2, min(ys), max(ys), n, 1 if cov >= 0 else -1])
(D / 'homoeolog_blocks.json').write_text(json.dumps(blocks, separators=(',', ':')))
same = sum(1 for b in blocks if b[0][0] == b[3][0])
genes = sum(b[6] for b in blocks)
print(f'{sum(len(v) for v in pairs.values()):,} homoeolog pairs between chromosomes; {len(blocks)} blocks '
      f'({same} within a homoeologous group), {genes:,} genes in blocks')
import collections
print(collections.Counter((b[0], b[3]) for b in blocks if b[0][0] != b[3][0]).most_common(8))
