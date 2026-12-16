#!/usr/bin/env python3
"""Reported candidate genes, keyed by RefSeq v1.1 gene id, for the expression views
(public/data/expression/candidates.json). Run after build_expression.py and whenever
candidate_genes.csv changes.

Only IWGSC gene models are used: a gene symbol or a functional description cannot be
placed on a gene model without guessing. RefSeq v1.1 ids (02G) are matched exactly;
v1.0 ids (01G) are matched to the v1.1 id with the same number when that id exists in
the expression data (IWGSC kept the number of every unchanged gene model) and are
flagged. RefSeq v2.1 ids (03G) are numbered differently and are counted but not mapped. Low-confidence (LC) models and ids that are not in the data are counted and left out.

Output: {"genes": {v11_id: [[trait, qtl_name, reference, doi, candidate_gene_id, matched_from_v10 0/1], ...]},
         "summary": {...}}
"""
import csv, json, re, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'public/data'
known = set()
for f in (D / 'expression').glob('[1-7][ABD].json'):
    known.update(r[0] for r in json.loads(f.read_text()))

out = collections.defaultdict(list)
stats = collections.Counter()
for r in csv.DictReader(open(D / 'candidate_genes.csv', newline='', encoding='utf-8')):
    if not r['gene_type'].startswith('IWGSC gene model'):
        continue
    for raw in re.split(r'[;,\s]+', r['gene']):
        g = re.sub(r'^\((?:HC|LC)\)', '', raw.strip()).split('.')[0]
        if re.match(r'^TraesCS([1-7][ABD]|U)03G\d{7}', g, re.I):
            stats['refseq_v21_not_mapped'] += 1   # v2.1 numbering differs; no correspondence table used
            continue
        m = re.match(r'^TraesCS([1-7][ABD]|U)0([12])G(\d{6})(LC)?$', g, re.I)
        if not m:
            continue
        stats['ids'] += 1
        if m.group(4):
            stats['low_confidence_skipped'] += 1
            continue
        v11 = f'TraesCS{m.group(1).upper()}02G{m.group(3)}'
        if v11 not in known:
            stats['unplaced_chrUn_or_absent'] += 1
            continue
        from10 = int(m.group(2) == '1')
        stats['matched_v10_by_number' if from10 else 'matched_v11'] += 1
        entry = [r['trait'], r['qtl_name'], r['reference'], r['doi'], r['id'], from10]
        if entry not in out[v11]:
            out[v11].append(entry)

summary = dict(stats, genes=len(out))
(D / 'expression/candidates.json').write_text(json.dumps({'genes': out, 'summary': summary}, separators=(',', ':')))
print(summary)
