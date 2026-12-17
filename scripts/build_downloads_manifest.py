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
    ('Analyses', 'putative_candidates.csv.gz', 'Putative candidate genes by position', 'Top-ranked genes (score >= 2 of 4: expression in trait tissues, tissue preference, annotation, reported candidate) inside every QTL/MetaQTL physical interval. Computed, not reported by the studies.'),
    ('Analyses', 'homoeolog_blocks.json', 'Homoeologous collinear blocks', 'Collinear A/B/D blocks from Ensembl Compara one-to-one homoeologs (JSON rows: chr1, start1, end1, chr2, start2, end2, gene pairs, orientation), as drawn in the circos view.'),
    ('Analyses', 'hotspots.csv', 'QTL hotspots', 'Regions where more independent studies map QTL than chance (2-Mb windows, permutation test, q < 0.01), with traits, genes and candidate genes.'),
    ('Analyses', 'hotspot_windows.csv', 'Study support per 2-Mb window', 'Independent studies, records and traits in every 2-Mb window of RefSeq v1.0, with the permutation q-value.'),
    ('Genes and markers', 'candidate_genes.csv', 'Candidate genes', 'Candidate genes named by QTL and MetaQTL studies, with the trait and the number of records naming each.'),
    ('Genes and markers', 'maps.csv', 'Linkage maps', 'Genetic maps loaded on the Linkage maps page.'),
    ('Genes and markers', 'map_loci.csv', 'Linkage-map loci', 'Marker positions (cM) on each linkage map.'),
    ('Gene expression', 'gene_expression_development.csv.gz', 'Gene expression across development', 'Mean TPM of 104,886 high-confidence genes in 32 tissues (Ramirez-Gonzalez et al. 2018, Science; PRJEB25639), with RefSeq v1.0 position, tau, peak tissue group and grain-preferential call. Gzip-compressed CSV.'),
    ('Sources', 'publications.csv', 'Source publications', 'Every paper behind the records, with DOI and journal.'),
]
out = []
for group, name, title, desc in FILES:
    p = D / name
    if not p.exists():
        continue
    import gzip
    with (gzip.open(p, 'rt', newline='', encoding='utf-8') if name.endswith('.gz') else open(p, newline='', encoding='utf-8')) as fh:
        r = csv.reader(fh)
        header = next(r)
        rows = sum(1 for _ in r)
    out.append({'group': group, 'title': title, 'path': name, 'description': desc,
                'rows': rows, 'columns': len(header), 'bytes': p.stat().st_size})
(D / 'downloads.json').write_text(json.dumps({'files': out}, indent=1))
print(f'{len(out)} files -> public/data/downloads.json')
