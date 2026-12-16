#!/usr/bin/env python3
"""Functional annotation of wheat RefSeq v1.1 genes for the interval gene lists
(public/data/expression/annot/<chr>.json).

Sources (downloaded into data_raw/annotation/, not in the repository):
  Ensembl Plants release 63  tsv/triticum_aestivum/Triticum_aestivum.IWGSC.63.uniprot.tsv.gz
      gene -> UniProt accession (SEQUENCE_MATCH links of the gene's proteins)
  UniProtKB, organism 4565   rest.uniprot.org/uniprotkb/stream?query=(organism_id:4565)&format=tsv
      &fields=accession,reviewed,protein_name,gene_names,xref_interpro,go_p,keyword
  InterPro                   ftp.ebi.ac.uk/pub/databases/interpro/current_release/entry.list (IPR id -> name)

Per gene the UniProt entry is chosen as: reviewed (Swiss-Prot) first, then the entry with
the most InterPro domains. Names in unreviewed (TrEMBL) entries are automatic
(UniRule/ARBA) and are marked as such on the site.

Output row per gene: [protein name, gene symbol, InterPro domain names (<= 4, '; '),
GO biological process terms (<= 3, '; '), reviewed 0/1, UniProt accession]
"""
import csv, gzip, json, re, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
A = ROOT / 'data_raw/annotation'
OUT = ROOT / 'public/data/expression/annot'
CHRS = [f'{i}{g}' for i in range(1, 8) for g in 'ABD']

ipr = {}
for r in csv.DictReader(open(A / 'interpro_entry.list', encoding='utf-8'), delimiter='\t'):
    ipr[r['ENTRY_AC']] = (r['ENTRY_TYPE'], r['ENTRY_NAME'])

up = {}
with gzip.open(A / 'uniprot_wheat.tsv.gz', 'rt', encoding='utf-8') as fh:
    for r in csv.DictReader(fh, delimiter='\t'):
        doms = [x for x in r['InterPro'].split(';') if x]
        # Families and domains describe a protein; sites and repeats add noise to a one-line summary.
        names = [ipr[d][1] for d in doms if d in ipr and ipr[d][0] in ('Family', 'Domain', 'Homologous_superfamily')]
        go = [re.sub(r'\s*\[GO:\d+\]', '', t).strip() for t in r['Gene Ontology (biological process)'].split(';') if t.strip()]
        name = re.split(r' \(', r['Protein names'])[0].strip()
        up[r['Entry']] = {
            'reviewed': r['Reviewed'] == 'reviewed', 'name': name,
            'symbol': (r['Gene Names'].split() or [''])[0] if r['Reviewed'] == 'reviewed' else '',
            'ipr': list(dict.fromkeys(names)), 'go': go, 'n': len(doms),
        }

links = collections.defaultdict(set)
with gzip.open(A / 'Triticum_aestivum.IWGSC.63.uniprot.tsv.gz', 'rt') as fh:
    for r in csv.DictReader(fh, delimiter='\t'):
        if r['info_type'] == 'SEQUENCE_MATCH':
            links[r['gene_stable_id']].add(r['xref'])

genes_by_chr = {c: [row[0] for row in json.loads((ROOT / f'public/data/expression/{c}.json').read_text())] for c in CHRS}
OUT.mkdir(parents=True, exist_ok=True)
n_all = n_ann = n_rev = n_ipr = 0
for c, ids in genes_by_chr.items():
    rows = {}
    for g in ids:
        n_all += 1
        cands = [up[a] | {'acc': a} for a in links.get(g, ()) if a in up]
        if not cands:
            continue
        best = sorted(cands, key=lambda x: (not x['reviewed'], -x['n'], x['acc']))[0]
        uninformative = re.fullmatch(r'(?i)(uncharacteri[sz]ed protein|predicted protein|unknown protein)', best['name'])
        name = '' if uninformative else best['name']
        if not (name or best['ipr'] or best['go']):
            continue
        n_ann += 1; n_rev += best['reviewed']; n_ipr += bool(best['ipr'])
        rows[g] = [name, best['symbol'], '; '.join(best['ipr'][:4]), '; '.join(best['go'][:3]), int(best['reviewed']), best['acc']]
    (OUT / f'{c}.json').write_text(json.dumps(rows, separators=(',', ':'), ensure_ascii=False))
summary = {'genes': n_all, 'annotated': n_ann, 'reviewed': n_rev, 'with_interpro': n_ipr,
           'sources': ['Ensembl Plants 63 gene-UniProt links', 'UniProtKB (organism 4565)', 'InterPro entry names']}
(OUT / 'summary.json').write_text(json.dumps(summary, indent=1))
print(summary)
