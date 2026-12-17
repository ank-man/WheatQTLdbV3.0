// Trait category of every QTL record, from normalizeTrait() (the site's own rules), for the Python
// analyses: scripts/.cache/trait_category.json {id: category}. Bundled with esbuild by build_hotspots.py.
import { readFileSync, writeFileSync } from 'fs'
import Papa from 'papaparse'
import { normalizeTrait } from '../src/lib/map'
const rows: any[] = Papa.parse(readFileSync('public/data/qtl.csv', 'utf8'), { header: true, skipEmptyLines: true }).data
const out: Record<string, string> = {}
for (const r of rows) out[r.id] = normalizeTrait(r)
writeFileSync('scripts/.cache/trait_category.json', JSON.stringify(out))
console.log(Object.keys(out).length, 'records categorised')
