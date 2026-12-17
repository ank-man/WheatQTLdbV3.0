#!/usr/bin/env python3
"""Links from WheatQTLdb genes to PGDD 2.0 (Plant Genome Duplication Database, chibba.agtec.uga.edu).

PGDD's bread-wheat genome "Triae" is Chinese Spring IWGSC RefSeq v1.1 on the v1.0 coordinates, with gene ids
Triae_<RefSeq id>.<transcript>. A PGDD locus page needs that exact transcript suffix, which is .1 for most genes
but not all, so the suffix of every gene is read from PGDD's own Triae gene table (the MCScanX GFF of one
Triae pair) and only the exceptions are stored. Output: public/data/expression/pgdd_triae.json
{"suffix": {id: n} (genes whose PGDD transcript is not .1), "missing": [ids not in PGDD], "n": genes linked}"""
import json, re, glob, pathlib, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = 'https://chibba.agtec.uga.edu/dotplot-app/assets/files/Triae_Tritu.gff'
pgdd = {}
for line in urllib.request.urlopen(URL, timeout=300).read().decode().splitlines():
    f = line.split('\t')
    if len(f) >= 4 and f[1].startswith('Triae_'):
        m = re.match(r'Triae_(TraesCS\w+?)\.(\d+)$', f[1])
        if m:
            pgdd.setdefault(m.group(1), (int(m.group(2)), f[0], int(f[2])))
ours = {}
for p in sorted(glob.glob(str(ROOT / 'public/data/expression/[1-7]?.json'))):
    for r in json.loads(pathlib.Path(p).read_text()):
        ours[r[0]] = r[1]
suffix = {g: v[0] for g, v in pgdd.items() if g in ours and v[0] != 1}
missing = sorted(g for g in ours if g not in pgdd)
moved = sum(1 for g, v in pgdd.items() if g in ours and v[2] != ours[g])
assert len(missing) < 0.01 * len(ours), f'{len(missing)} genes not in PGDD Triae'
out = {'genome': 'Triae', 'site': 'https://chibba.agtec.uga.edu', 'n': len(ours) - len(missing), 'suffix': suffix, 'missing': missing}
(ROOT / 'public/data/expression/pgdd_triae.json').write_text(json.dumps(out, separators=(',', ':')))
print(f'{out["n"]:,} of {len(ours):,} genes in PGDD Triae; {len(suffix):,} with a transcript other than .1; '
      f'{len(missing)} missing; {moved} with a different start coordinate')
