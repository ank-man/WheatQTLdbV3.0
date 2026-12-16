#!/bin/sh
# Write public/data/bad_dois.json: DOIs used in reference links that doi.org does not resolve
# (handle API responseCode != 1). Run after data changes; needs node/esbuild from the project.
set -e
cd "$(dirname "$0")/.."
T=scripts/.doicheck; mkdir -p "$T"
cat > "$T/x.mts" <<'TS'
import { readFileSync, writeFileSync } from 'fs'
import Papa from 'papaparse'
const set = new Set<string>()
for (const f of ['qtl.csv', 'metaqtl.csv', 'epistatic.csv', 'candidate_genes.csv']) {
  const rows: any[] = Papa.parse(readFileSync(`public/data/${f}`, 'utf8'), { header: true }).data
  for (const r of rows) {
    const d = String(r.doi ?? '').trim().replace(/(10\.\d{4,9}\/)\s+/, '$1')
    const m = d.match(/10\.\d{4,9}\/[^\s?#&]+/)
    if (!m) continue
    let x = decodeURIComponent(m[0]).replace(/(\/(full|abstract|pdf|epdf|html|meta|fulltext|full-text|summary))+\/?$/i, '').replace(/\.pdf$/i, '')
      .replace(/\/(tables|figures|figure|table)\/\d+$/i, '').replace(/^(10\.1101\/[\d.]+)v\d+(\.[a-z-]+)?$/i, '$1').replace(/[/.,;)]+$/, '')
    set.add(x)
  }
}
writeFileSync(process.argv[2], [...set].join('\n'))
TS
npx esbuild --bundle --platform=node --format=esm "$T/x.mts" --outfile="$T/x.mjs" --log-level=error
node "$T/x.mjs" "$T/dois.txt"
xargs -P 12 -I{} sh -c 'c=$(curl -s -m 20 "https://doi.org/api/handles/{}" | grep -o "\"responseCode\":[0-9]*" | cut -d: -f2); [ "$c" = "1" ] || echo "{}"' < "$T/dois.txt" > "$T/bad.txt"
python3 -c "import json,sys; print(json.dumps(sorted(set(l.strip() for l in open(sys.argv[1]) if l.strip()))))" "$T/bad.txt" > public/data/bad_dois.json
echo "$(wc -l < "$T/dois.txt") DOIs checked; $(python3 -c "import json;print(len(json.load(open('public/data/bad_dois.json'))))") unresolved -> public/data/bad_dois.json"
