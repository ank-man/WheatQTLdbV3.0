// Trait category of every QTL and MetaQTL record, from normalizeTrait() (the site's own rules), for the Python
// analyses: scripts/.cache/trait_category.json {id: category}. Bundled with esbuild by build_hotspots.py.
import { readFileSync, writeFileSync } from 'fs'
import Papa from 'papaparse'
import { normalizeTrait } from '../src/lib/map'
const out: Record<string, string> = {}
for (const f of ['qtl.csv', 'metaqtl.csv']) {
  const rows: any[] = Papa.parse(readFileSync(`public/data/${f}`, 'utf8'), { header: true, skipEmptyLines: true }).data
  for (const r of rows) out[r.id] = normalizeTrait(r)
}
writeFileSync('scripts/.cache/trait_category.json', JSON.stringify(out))
console.log(Object.keys(out).length, 'records categorised')
