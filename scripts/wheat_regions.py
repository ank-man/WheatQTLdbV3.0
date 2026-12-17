"""Shared interval rules: the same as recordRegion() in src/lib/expression.ts."""
import re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
LEN = {}
_ts = (ROOT / 'src/lib/assemblies.ts').read_text()
_block = re.search(r"'IWGSC RefSeq v1\.0':\s*\{.*?lengths:\s*\{(.*?)\}", _ts, re.S).group(1)
for m in re.finditer(r"'([1-7][ABD])':\s*(\d+)", _block):
    LEN[m.group(1)] = int(m.group(2))
assert len(LEN) == 21, LEN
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



# ---- study-level check of numeric fields ---------------------------------------------------------
# Some studies put marker IDs in a field that otherwise holds positions: DArTseq clone IDs are 6-7 digit
# numbers (1057112, 3938710) that read as base pairs in the first 8 Mb of every chromosome. Genuine
# positions spread along the chromosome; when most of one study's numbers in a field fall below 12 Mb,
# that field is taken to hold IDs, for that study only. FIELDS index: 0 = position field, 1 = markers.
ID_FRACTION, ID_MIN_N, ID_BELOW = 0.6, 3, 12e6
_flags = None


def id_fields(D):
    """{(reference, field index)} whose numbers are IDs, not positions; written to position_flags.json."""
    import csv, collections, json
    global _flags
    if _flags is not None:
        return _flags
    mids = collections.defaultdict(list)
    for name in ('qtl.csv', 'metaqtl.csv'):
        for r in csv.DictReader(open(D / name, newline='', encoding='utf-8')):
            for i, f in enumerate(('position_interval', 'associated_markers')):
                g = region(r['chromosome'], r.get(f))
                if g:
                    mids[((r.get('reference') or '').strip(), i)].append((g[1] + g[2]) / 2)
    _flags = {k for k, v in mids.items() if len(v) >= ID_MIN_N and sum(x < ID_BELOW for x in v) / len(v) >= ID_FRACTION}
    out = collections.defaultdict(list)
    for ref, i in sorted(_flags):
        out[ref].append(['position_interval', 'associated_markers'][i])
    (D / 'position_flags.json').write_text(json.dumps(out, indent=0))
    return _flags


def record_region(r, D):
    """region() over the position then markers field, skipping fields flagged for the record's study."""
    fl = id_fields(D)
    ref = (r.get('reference') or '').strip()
    fields = [r.get(f) if (ref, i) not in fl else '' for i, f in enumerate(('position_interval', 'associated_markers'))]
    return region(r['chromosome'], *fields)
