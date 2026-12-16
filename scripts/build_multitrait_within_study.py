#!/usr/bin/env python3
"""Multi-trait QTL computed within studies (public/data/multitrait_within_study.csv).

The curated multi-trait table holds only the curators' multi-trait files (Drought,
Developmental, Zn). Many more loci in the main QTL table were reported by one study
for two or more traits: the same marker (or flanking-marker pair) on the same
chromosome, in the same paper, with different traits or parameters. This script
groups them. Environment / year suffixes ("Grain yield_M_17") are removed before
traits are counted, so one trait measured in several environments counts once.
The curated table and its counts are not changed.

Run: python3 scripts/build_multitrait_within_study.py
"""
import csv, re, collections, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'public/data/qtl.csv'
OUT = ROOT / 'public/data/multitrait_within_study.csv'

ENV = re.compile(r'[_\s]+(?:[A-Za-z]{1,3}[_\s]*)?\d{2,4}$')


def trait_name(rec):
    p = (rec['parameter'] or '').strip()
    prev = None
    while p and p != prev:          # "Grain yield_M_17" -> "Grain yield"
        prev, p = p, ENV.sub('', p).strip()
    return p or (rec['trait'] or '').strip()


def main():
    rows = list(csv.DictReader(open(SRC, newline='', encoding='utf-8')))
    groups = collections.defaultdict(list)
    for r in rows:
        if r.get('multi_trait') == 'yes':
            continue
        m = (r['associated_markers'] or '').strip()
        if not m or not re.search(r'[A-Za-z]', m) and len(m) < 6:
            continue                # a bare cM number is not a shared locus
        study = (r['doi'] or r['reference'] or '').strip().lower()
        if not study:
            continue
        groups[(study, (r['chromosome'] or '').strip().upper(), m.lower())].append(r)

    out = []
    for (_, chrom, _), recs in groups.items():
        traits = {}
        for r in recs:
            t = trait_name(r)
            if t:
                traits.setdefault(t.lower(), t)
        if len(traits) < 2:
            continue
        first = recs[0]
        uniq = lambda key: '; '.join(dict.fromkeys(x[key].strip() for x in recs if x[key].strip()))
        out.append({
            'chromosome': chrom,
            'associated_markers': first['associated_markers'].strip(),
            'position_interval': uniq('position_interval'),
            'n_traits': len(traits),
            'traits': '; '.join(sorted(traits.values(), key=str.lower)),
            'categories': uniq('trait'),
            'n_records': len(recs),
            'qtl_names': uniq('qtl_name'),
            'method': uniq('method'),
            'species': first['species'],
            'reference': first['reference'],
            'doi': first['doi'],
            'year': first['year'],
            'record_ids': ' '.join(x['id'] for x in recs),
        })
    out.sort(key=lambda r: (-r['n_traits'], r['chromosome'], r['reference']))
    for i, r in enumerate(out, 1):
        r['mt_id'] = f'MTS{i:05d}'
    cols = ['mt_id', 'species', 'chromosome', 'associated_markers', 'position_interval', 'n_traits', 'traits',
            'categories', 'n_records', 'qtl_names', 'method', 'reference', 'doi', 'year', 'record_ids']
    with open(OUT, 'w', newline='', encoding='utf-8') as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        w.writerows(out)
    multi_cat = sum(1 for r in out if ';' in r['categories'])
    print(f'{len(out)} multi-trait loci within studies ({multi_cat} spanning 2+ trait categories) -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
