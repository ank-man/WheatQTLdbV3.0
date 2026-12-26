"""Turn the NIAB wheat pedigree into the tables the site reads.

Input   data/raw/pedigree/niab_wheat_pedigree.tsv   ID, P1, P2 (Helium format)
        data/raw/pedigree/niab_wheat_info.tsv       ID, year, country

        Nick Fradgley's compilation on figshare (doi:10.6084/m9.figshare.11522520), an updated and
        edited version of the pedigree published with Fradgley et al. 2019, PLoS Biology 17:e3000071,
        extended to the AHDB recommended list. European varieties dominate it, but 30-odd countries
        are represented, so this is a worldwide pedigree rather than a national one.

What it does beyond copying the file:

* A Helium pedigree writes an unnamed cross as the two parents joined by "_x_", so a node such as
  "Capelle-Desprez_x_(Etoile-de-Choisy_X_Hybride-de-Lobau)" is a cross, not a variety. Those are
  kept as nodes - they are real steps in the breeding - but marked as crosses, and their own
  parents are read out of the name where the name states them, which adds edges the file leaves out.
* Normalises the spellings that keep one variety apart (hyphens, underscores, case, trailing
  selection numbers), so an apparent orphan joins the variety it names.
* Drops any edge that would make a line its own ancestor, and says which.
* Walks the graph for depth, descendants and each line's founder composition by the halving rule,
  which gives the coefficient of parentage between any two varieties.

Outputs (public/data/): pedigree_lines.csv, pedigree_edges.csv, pedigree_founders.csv,
pedigree_contrib.csv, pedigree_decades.csv, pedigree_graph.json, pedigree_summary.json
"""
import csv, json, re, sys
from collections import Counter, defaultdict, deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PED = ROOT / 'data/raw/pedigree/niab_wheat_pedigree.tsv'
INFO = ROOT / 'data/raw/pedigree/niab_wheat_info.tsv'
OUT = ROOT / 'public/data'

BLANK = {'', 'na', 'none', 'nan', 'unknown', '-', '?', 'null', 'missing'}

COUNTRY = {
    'GBR': 'United Kingdom', 'FRA': 'France', 'DEU': 'Germany', 'USA': 'United States',
    'SWE': 'Sweden', 'AUSL': 'Australia', 'NLD': 'Netherlands', 'MEX': 'Mexico', 'CAN': 'Canada',
    'BEL': 'Belgium', 'FIN': 'Finland', 'DNK': 'Denmark', 'AUT': 'Austria', 'CHE': 'Switzerland',
    'ITA': 'Italy', 'ESP': 'Spain', 'POL': 'Poland', 'CZE': 'Czechia', 'HUN': 'Hungary',
    'ROU': 'Romania', 'RUS': 'Russia', 'UKR': 'Ukraine', 'JPN': 'Japan', 'CHN': 'China',
    'IND': 'India', 'ARG': 'Argentina', 'BRA': 'Brazil', 'CHL': 'Chile', 'ZAF': 'South Africa',
    'NZL': 'New Zealand', 'TUR': 'Turkey', 'IRN': 'Iran', 'KEN': 'Kenya', 'EGY': 'Egypt',
    'NOR': 'Norway', 'IRL': 'Ireland', 'PRT': 'Portugal', 'YUG': 'Yugoslavia', 'BGR': 'Bulgaria',
    'SRB': 'Serbia', 'HRV': 'Croatia', 'SVK': 'Slovakia', 'LTU': 'Lithuania', 'LVA': 'Latvia',
    'EST': 'Estonia', 'ISR': 'Israel', 'KAZ': 'Kazakhstan', 'URY': 'Uruguay', 'PAK': 'Pakistan',
    # spellings the compilation also uses
    'AUS': 'Austria', 'AUSL': 'Australia', 'RUSS': 'Russia', 'ISRL': 'Israel', 'BULGR': 'Bulgaria',
    'SWITZ': 'Switzerland', 'PORT': 'Portugal', 'NZ': 'New Zealand', 'KOR': 'South Korea',
    'COL': 'Colombia', 'ZWE': 'Zimbabwe', 'GRC': 'Greece', 'TUN': 'Tunisia', 'SUD': 'Sudan',
    'ETH': 'Ethiopia', 'MAR': 'Morocco', 'DZA': 'Algeria', 'SYR': 'Syria', 'AFG': 'Afghanistan',
    'NLD,BEL': 'Netherlands / Belgium',
}


def blank(v) -> bool:
    return v is None or str(v).strip().lower() in BLANK


def clean(v) -> str:
    return re.sub(r'\s+', ' ', str(v or '')).strip()


def display(name: str) -> str:
    """Helium writes spaces as underscores; put them back, but keep a cross readable."""
    s = clean(name).replace('_x_', ' x ').replace('_X_', ' x ').replace('_', ' ')
    return re.sub(r'\s+', ' ', s).strip()


def key(name: str) -> str:
    """One key per variety: case, hyphens, underscores and spaces are not differences."""
    s = display(name).lower()
    s = re.sub(r'[\s\-_.,]+', '', s)
    return s


CROSS = re.compile(r'(?<!^)(?:_x_|_X_| x | X )(?![^(]*\))')


def split_cross(name: str):
    """The two sides of a cross written into the node's own name, or None."""
    s = clean(name)
    depth = 0
    for i, ch in enumerate(s):
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        elif depth == 0:
            for tok in ('_x_', '_X_', ' x ', ' X '):
                if s[i:i + len(tok)] == tok:
                    a, b = s[:i].strip(), s[i + len(tok):].strip()
                    if a and b:
                        return strip_brackets(a), strip_brackets(b)
    return None


def strip_brackets(s: str) -> str:
    s = s.strip()
    while len(s) > 1 and s[0] in '([' and s[-1] in ')]' and balanced(s[1:-1]):
        s = s[1:-1].strip()
    return s


def balanced(s: str) -> bool:
    d = 0
    for ch in s:
        if ch in '([':
            d += 1
        elif ch in ')]':
            d -= 1
            if d < 0:
                return False
    return d == 0


# ---------------------------------------------------------------- read
def read_tsv(path):
    rows, header = [], None
    with open(path, encoding='utf-8', errors='replace') as fh:
        for line in fh:
            if line.startswith('#'):
                continue
            parts = line.rstrip('\n').split('\t')
            if header is None:
                header = [p.strip() for p in parts]
                continue
            rows.append(dict(zip(header, parts)))
    return rows, header


ped_rows, _ = read_tsv(PED)
info_rows, _ = read_tsv(INFO)
print(f'{len(ped_rows):,} pedigree rows, {len(info_rows):,} info rows from the NIAB compilation')

names, parents, origin, spellings = {}, {}, {}, defaultdict(set)
conflict, is_cross = {}, set()


def add(name: str) -> str:
    k = key(name)
    if not k:
        return ''
    d = display(name)
    if k not in names or (len(d) < len(names[k]) and ' x ' not in d):
        names[k] = d
    spellings[k].add(d)
    if split_cross(name):
        is_cross.add(k)
    return k


for r in ped_rows:
    k = add(r.get('ID', ''))
    if not k:
        continue
    ps = [add(r.get('P1', '')), add(r.get('P2', ''))]
    ps = [p for p in ps if p and p != k]
    if not ps:
        continue
    if k in parents and parents[k] != ps:
        conflict[k] = ' / '.join(names.get(p, p) for p in parents[k])
        continue
    parents[k] = ps
    origin[k] = 'reported'

# ---------------------------------------------------------------- parents read out of a cross name
resolved = Counter()
for k in list(names):
    if parents.get(k):
        continue
    sides = split_cross(names[k])
    if not sides:
        continue
    ps = [add(s) for s in sides]
    ps = [p for p in ps if p and p != k]
    if len(ps) == 2:
        parents[k] = ps
        origin[k] = 'parsed from the cross in the name'
        resolved['parsed from the cross in the name'] += 1
for kind, n in resolved.items():
    print(f'  resolved {n:,}: {kind}')

# ---------------------------------------------------------------- no line is its own ancestor
def ancestors(start, limit=400_000):
    seen, q, n = set(), deque(parents.get(start, [])), 0
    while q and n < limit:
        a = q.popleft(); n += 1
        if a in seen:
            continue
        seen.add(a)
        q.extend(parents.get(a, []))
    return seen


cycles = []
for k in list(parents):
    keep = []
    for p in parents[k]:
        if k in ancestors(p):
            cycles.append((names[k], names[p]))
            continue
        keep.append(p)
    if keep != parents[k]:
        parents[k] = keep
        origin[k] = (origin.get(k, '') + '; an impossible parent was dropped').lstrip('; ')
if cycles:
    print(f'  dropped {len(cycles)} edge(s) that made a line its own ancestor, e.g. '
          + ', '.join(f'{c} <- {p}' for c, p in cycles[:3]))

# ---------------------------------------------------------------- graph measures
children = defaultdict(list)
for k, ps in parents.items():
    for p in ps:
        children[p].append(k)

sys.setrecursionlimit(50_000)


def memo_depth():
    depth, state = {}, {}

    def go(k):
        if k in depth:
            return depth[k]
        if state.get(k) == 'open':
            return 0
        state[k] = 'open'
        ps = [p for p in parents.get(k, []) if p in names]
        depth[k] = 0 if not ps else 1 + max(go(p) for p in ps)
        state[k] = 'done'
        return depth[k]

    for k in list(names):
        go(k)
    return depth


depth = memo_depth()


def descendants(k):
    seen, q = set(), deque(children.get(k, []))
    while q:
        c = q.popleft()
        if c in seen:
            continue
        seen.add(c)
        q.extend(children.get(c, []))
    return seen


def founder_mix():
    mix, state = {}, {}

    def go(k):
        if k in mix:
            return mix[k]
        if state.get(k) == 'open':
            return {k: 1.0}
        state[k] = 'open'
        ps = [p for p in parents.get(k, []) if p in names]
        if not ps:
            out = {k: 1.0}
        else:
            share = 1.0 / len(ps)
            acc = defaultdict(float)
            for p in ps:
                for f, v in go(p).items():
                    acc[f] += v * share
            out = {f: v for f, v in acc.items() if v >= 0.0005}
        state[k] = 'done'
        mix[k] = out
        return out

    for k in list(names):
        go(k)
    return mix


mix = founder_mix()
is_founder = {k for k in names if not [p for p in parents.get(k, []) if p in names]}
print(f'  {len(is_founder):,} lines have no known parent; deepest pedigree is {max(depth.values())} generations')

# ---------------------------------------------------------------- year and country
meta = {}
for r in info_rows:
    k = key(r.get('ID', ''))
    if not k:
        continue
    year = clean(r.get('Year=n', ''))
    cc = clean(r.get('country=n', ''))
    meta[k] = {
        'year': year if re.fullmatch(r'\d{3,4}', year) else '',
        'country_code': cc,
        'country': COUNTRY.get(cc, cc),
        'decade': f'{int(year) // 10 * 10}s' if re.fullmatch(r'\d{4}', year) else '',
    }

# ---------------------------------------------------------------- write
OUT.mkdir(parents=True, exist_ok=True)
nkids = {k: len(descendants(k)) for k in names}
carry = defaultdict(list)
for k, m in mix.items():
    for f, v in m.items():
        carry[f].append(v)


def group_of(k):
    if k in is_cross:
        return 'Cross'
    if k in is_founder:
        return 'No parents recorded'
    return 'Variety'


with open(OUT / 'pedigree_lines.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['line', 'parent1', 'parent2', 'parent_source', 'group', 'year', 'decade', 'country',
                'country_code', 'generations', 'n_descendants', 'n_children', 'top_founder',
                'top_founder_share', 'other_parents_reported', 'spellings'])
    for k in sorted(names, key=lambda x: names[x].lower()):
        ps = [p for p in parents.get(k, []) if p in names]
        m = meta.get(k, {})
        top = max(mix.get(k, {}).items(), key=lambda kv: kv[1], default=(None, 0))
        w.writerow([
            names[k], names.get(ps[0], '') if ps else '', names.get(ps[1], '') if len(ps) > 1 else '',
            origin.get(k, 'none reported'), group_of(k), m.get('year', ''), m.get('decade', ''),
            m.get('country', ''), m.get('country_code', ''), depth.get(k, 0), nkids.get(k, 0),
            len(children.get(k, [])), names.get(top[0], '') if top[0] else '',
            f'{top[1]:.3f}' if top[0] else '', conflict.get(k, ''),
            ' | '.join(sorted(spellings[k])) if len(spellings[k]) > 1 else '',
        ])

with open(OUT / 'pedigree_edges.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['line', 'parent', 'role', 'source'])
    for k in sorted(names, key=lambda x: names[x].lower()):
        for i, p in enumerate([p for p in parents.get(k, []) if p in names]):
            w.writerow([names[k], names[p], f'parent{i + 1}', origin.get(k, '')])

with open(OUT / 'pedigree_founders.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['founder', 'country', 'n_descendants', 'mean_contribution', 'summed_contribution', 'lines_carrying'])
    rows = [(names.get(f, f), meta.get(f, {}).get('country', ''), nkids.get(f, 0),
             sum(vs) / len(vs), sum(vs), len(vs)) for f, vs in carry.items()]
    for r in sorted(rows, key=lambda r: -r[4]):
        w.writerow([r[0], r[1], r[2], f'{r[3]:.4f}', f'{r[4]:.1f}', r[5]])

with open(OUT / 'pedigree_contrib.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['line', 'founder', 'contribution'])
    for k in sorted(names, key=lambda x: names[x].lower()):
        for f, v in sorted(mix.get(k, {}).items(), key=lambda kv: -kv[1])[:8]:
            if v >= 0.01 and f != k:
                w.writerow([names[k], names.get(f, f), f'{v:.4f}'])

# ---------------------------------------------------------------- the base, decade by decade
top_f = [f for f, _ in sorted(carry.items(), key=lambda kv: -sum(kv[1]))[:10]]
river, river_n = defaultdict(lambda: defaultdict(float)), Counter()
country_by_decade = defaultdict(Counter)
for k, m in meta.items():
    dec = m.get('decade')
    if not dec or k not in names:
        continue
    river_n[dec] += 1
    country_by_decade[dec][m.get('country') or '?'] += 1
    m2 = mix.get(k, {})
    for f in top_f:
        river[dec][f] += m2.get(f, 0.0)
    river[dec]['other'] += max(0.0, sum(m2.values()) - sum(m2.get(f, 0) for f in top_f))

with open(OUT / 'pedigree_decades.csv', 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['decade', 'n_lines', 'founder', 'mean_share'])
    for dec in sorted(river):
        n = river_n[dec]
        for f in top_f + ['other']:
            v = river[dec].get(f, 0.0) / max(1, n)
            if v > 0:
                w.writerow([dec, n, names.get(f, f), f'{v:.4f}'])

# ---------------------------------------------------------------- compact graph for the browser
order = sorted(names, key=lambda k: names[k].lower())
idx = {k: i for i, k in enumerate(order)}
GROUPS = ['', 'Variety', 'Cross', 'No parents recorded']
graph = {
    'names': [names[k] for k in order],
    'p1': [idx[parents[k][0]] if parents.get(k) and parents[k][0] in idx else -1 for k in order],
    'p2': [idx[parents[k][1]] if len(parents.get(k, [])) > 1 and parents[k][1] in idx else -1 for k in order],
    'gen': [depth.get(k, 0) for k in order],
    'desc': [nkids.get(k, 0) for k in order],
    'group': [GROUPS.index(group_of(k)) if group_of(k) in GROUPS else 0 for k in order],
    'groups': GROUPS,
    'year': {str(idx[k]): meta[k]['year'] for k in order if meta.get(k, {}).get('year')},
    'country': {str(idx[k]): meta[k]['country'] for k in order if meta.get(k, {}).get('country')},
    'source': {str(idx[k]): origin[k] for k in order if origin.get(k) and origin[k] != 'reported'},
    'conflict': {str(idx[k]): conflict[k] for k in order if k in conflict},
    'alias': {sp: idx[k] for k in order for sp in spellings[k] if sp != names[k]},
}
(OUT / 'pedigree_graph.json').write_text(json.dumps(graph, separators=(',', ':')))
print(f"  pedigree_graph.json {len(json.dumps(graph, separators=(',', ':'))) / 1024:.0f} KB ({len(order):,} lines)")

countries = Counter(m['country'] for m in meta.values() if m.get('country'))
summary = {
    'n_lines': len(names),
    'n_edges': sum(len([p for p in ps if p in names]) for ps in parents.values()),
    'n_rows_source': len(ped_rows),
    'n_varieties': sum(1 for k in names if k not in is_cross),
    'n_crosses': len(is_cross),
    'resolved': dict(resolved),
    'n_reported_both': sum(1 for k in names if origin.get(k) == 'reported'),
    'n_unresolved': len(is_founder),
    'n_founders_labelled': len(is_founder),
    'max_generations': max(depth.values()),
    'mean_generations': round(sum(depth.values()) / len(depth), 2),
    'n_with_year': sum(1 for m in meta.values() if m.get('year')),
    'n_countries': len(countries),
    'countries': countries.most_common(25),
    'decades': sorted((d, n) for d, n in river_n.items()),
    'top_founders': [
        {'founder': names.get(f, f), 'country': meta.get(f, {}).get('country', ''),
         'summed': round(sum(vs), 1), 'lines': len(vs), 'mean': round(sum(vs) / len(vs), 4)}
        for f, vs in sorted(carry.items(), key=lambda kv: -sum(kv[1]))[:25]],
    'river_founders': [names.get(f, f) for f in top_f],
    'n_conflicting_rows': len(conflict),
    'n_cycles_dropped': len(cycles),
    'n_aliases': sum(len(v) - 1 for v in spellings.values() if len(v) > 1),
    'source': ('NIAB wheat pedigree (Fradgley, figshare doi:10.6084/m9.figshare.11522520), an edited '
               'and extended version of the pedigree published with Fradgley et al. 2019, '
               'PLoS Biology 17:e3000071'),
}
(OUT / 'pedigree_summary.json').write_text(json.dumps(summary, indent=1))
print(f"wrote pedigree_lines.csv ({len(names):,}), pedigree_edges.csv ({summary['n_edges']:,}), "
      f"pedigree_founders.csv, pedigree_contrib.csv, pedigree_summary.json")
print(f"  {summary['n_varieties']:,} named varieties and {summary['n_crosses']:,} unnamed crosses · "
      f"{summary['n_countries']} countries · reported both parents {summary['n_reported_both']:,} · "
      f"without a parent {len(is_founder):,}")
