#!/usr/bin/env python3
"""Write public/data/downloads.json (rows and size of every downloadable table) for the Downloads page.
Run after any data rebuild: python3 scripts/build_downloads_manifest.py"""
import csv, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'public/data'
FILES = [
    ('QTL and MTA', 'qtl.csv', 'QTL / MTA', 'All curated QTL (interval mapping) and marker-trait associations (GWAS): trait, parameter, cross, population, method, chromosome, position, markers, PVE, candidate gene, reference.'),
    ('QTL and MTA', 'multitrait_within_study.csv', 'Multi-trait QTL within studies', 'Loci one study reported for two or more traits at the same marker on the same chromosome, with the IDs of the QTL records grouped.'),
    ('QTL and MTA', 'epistatic.csv', 'Epistatic QTL (QTL x QTL)', 'Pairs of interacting QTL with both loci, positions, markers, LOD and PVE.'),
    ('QTL and MTA', 'metaqtl.csv', 'MetaQTL', 'Published meta-QTL with interval, markers and candidate genes.'),
    ('Genes and markers', 'candidate_genes.csv', 'Candidate genes', 'Candidate genes named by QTL and MetaQTL studies, with the trait and the number of records naming each.'),
    ('Genes and markers', 'maps.csv', 'Linkage maps', 'Genetic maps loaded on the Linkage maps page.'),
    ('Genes and markers', 'map_loci.csv', 'Linkage-map loci', 'Marker positions (cM) on each linkage map.'),
    ('Sources', 'publications.csv', 'Source publications', 'Every paper behind the records, with DOI and journal.'),
]
out = []
for group, name, title, desc in FILES:
    p = D / name
    if not p.exists():
        continue
    with open(p, newline='', encoding='utf-8') as fh:
        r = csv.reader(fh)
        header = next(r)
        rows = sum(1 for _ in r)
    out.append({'group': group, 'title': title, 'path': name, 'description': desc,
                'rows': rows, 'columns': len(header), 'bytes': p.stat().st_size})
(D / 'downloads.json').write_text(json.dumps({'files': out}, indent=1))
print(f'{len(out)} files -> public/data/downloads.json')
