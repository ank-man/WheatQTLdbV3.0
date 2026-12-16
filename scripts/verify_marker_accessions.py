#!/usr/bin/env python3
"""Which accession-like marker names are real wheat (Triticeae) sequences in NCBI Nucleotide
(public/data/ncbi_marker_accessions.json). The site links a marker to NCBI only when it is listed here.

A string such as "BE293342" looks like a GenBank accession but may be an unrelated record (that one is a
human EST), or the curator's label for something else. Each candidate is looked up with NCBI E-utilities
(esummary, batches of 200, <= 3 requests per second, no API key) and kept only if the record's organism
is in the Triticeae (Triticum, Aegilops, Hordeum, Secale, Thinopyrum, Dasypyrum, Haynaldia, x Triticosecale).
Output: {accession: "organism | title"}"""
import csv, json, re, time, pathlib, urllib.request, urllib.parse, xml.etree.ElementTree as ET
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'public/data'
ACC = re.compile(r'\b([A-Z]\d{5}|[A-Z]{2}\d{6}|(?:NC|NG|NM|NR|NT|NW|XM|XR)_\d{6,9})(?:\.\d+)?\b')
TRITICEAE = re.compile(r'Triticum|Aegilops|Hordeum|Secale|Thinopyrum|Dasypyrum|Haynaldia|Triticosecale|Agropyron|Elymus|Leymus', re.I)
cands = set()
for name, cols in [('qtl.csv', ['associated_markers']), ('metaqtl.csv', ['associated_markers']), ('epistatic.csv', ['markers1', 'markers2'])]:
    for r in csv.DictReader(open(D / name, newline='', encoding='utf-8')):
        for c in cols:
            cands.update(m.group(1) for m in ACC.finditer(r.get(c) or ''))
cands = sorted(cands)
print(len(cands), 'accession-like strings')
ok = {}
for i in range(0, len(cands), 200):
    batch = cands[i:i + 200]
    url = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?' + urllib.parse.urlencode(
        {'db': 'nuccore', 'id': ','.join(batch), 'tool': 'wheatqtldb_build'})
    for attempt in range(4):
        try:
            xml = urllib.request.urlopen(url, timeout=60).read(); break
        except Exception:
            time.sleep(3 * (attempt + 1))
    else:
        raise SystemExit(f'E-utilities failed at batch {i}')
    for doc in ET.fromstring(xml).iter('DocSum'):
        item = {it.get('Name'): (it.text or '') for it in doc.iter('Item')}
        acc = item.get('Caption', '')
        title = item.get('Title', '')
        org = re.match(r'(\S+ \S+)', title.split(' cDNA')[0])
        tax_ok = TRITICEAE.search(title)
        if acc and tax_ok:
            ok[acc] = title[:160]
    time.sleep(0.4)
(D / 'ncbi_marker_accessions.json').write_text(json.dumps(ok, indent=0))
print(f'{len(ok)} verified Triticeae records of {len(cands)} candidates')
