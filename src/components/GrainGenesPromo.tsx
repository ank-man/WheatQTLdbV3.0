import { ExternalLink } from 'lucide-react'
import { grainGenesUrl } from '../lib/externalLinks'

const logo = `${import.meta.env.BASE_URL}images/logos/graingenes-mark.png`

/** The GrainGenes mark with its name, as in the GrainGenes site header. */
function GgLogo({ size }: { size: 'sm' | 'lg' }) {
  return (
    <span className="inline-flex items-center gap-2">
      <img src={logo} alt="" className={size === 'lg' ? 'h-12 w-12' : 'h-8 w-8'} loading="lazy" />
      <span className={`font-semibold tracking-tight text-[#2b2b2b] ${size === 'lg' ? 'text-2xl' : 'text-base'}`}>GrainGenes</span>
    </span>
  )
}
const GG = 'https://wheat.pw.usda.gov/GG3/'
const GG_BROWSERS = 'https://wheat.pw.usda.gov/jb/'

/**
 * GrainGenes (USDA-ARS), the companion resource for wheat gene symbols, markers, maps and genetic stocks.
 * variant "band": full-width block for the home page; "inline": a compact card for analysis pages.
 */
export default function GrainGenesPromo({ variant = 'inline', context }: { variant?: 'band' | 'inline'; context?: string }) {
  if (variant === 'inline') {
    return (
      <aside className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white px-4 py-3 text-sm">
        <GgLogo size="sm" />
        <p className="min-w-[16rem] flex-1 text-wheat-800">
          {context ?? 'Need more on a gene or marker?'} <strong>GrainGenes</strong> curates wheat gene symbols, markers,
          genetic maps, QTL and genetic stocks; gene and marker names in WheatQTLdb link to their GrainGenes reports.
        </p>
        <a className="btn px-2.5 py-1 text-xs" href={GG_BROWSERS} target="_blank" rel="noreferrer">Genome browsers <ExternalLink className="h-3 w-3" /></a>
        <a className="btn-primary px-2.5 py-1 text-xs" href={GG} target="_blank" rel="noreferrer">Open GrainGenes <ExternalLink className="h-3 w-3" /></a>
      </aside>
    )
  }
  const examples: [string, 'gene' | 'marker'][] = [['Vrn-A1', 'gene'], ['Rht-B1', 'gene'], ['Xgwm261', 'marker']]
  return (
    <section className="overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-green-50">
      <div className="grid items-center gap-6 p-6 sm:p-8 md:grid-cols-[auto_1fr_auto]">
        <a href={GG} target="_blank" rel="noreferrer" className="justify-self-center"><GgLogo size="lg" /></a>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">Companion resource</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-wheat-900">Genes, markers and maps in GrainGenes</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-wheat-700">
            <strong>GrainGenes</strong>, the USDA-ARS database for Triticeae and oat, is the curatorial home of wheat gene
            symbols, molecular markers, genetic maps, QTL and genetic stocks, with genome browsers for the wheat assemblies.
            Gene symbols and marker names in WheatQTLdb records open their GrainGenes reports, so a QTL can be followed to
            the gene catalogue, the primer sequences of its markers and the maps it was placed on.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {examples.map(([n, cls]) => {
              const u = grainGenesUrl(n, cls)
              return u ? (
                <a key={n} className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-white px-2.5 py-1 hover:bg-amber-50" href={u} target="_blank" rel="noreferrer">
                  {cls === 'gene' ? <i>{n}</i> : n} <span className="text-wheat-500">{cls}</span> <ExternalLink className="h-3 w-3" />
                </a>
              ) : null
            })}
          </div>
        </div>
        <div className="flex flex-col gap-2 justify-self-start md:justify-self-end">
          <a className="btn-primary" href={GG} target="_blank" rel="noreferrer">Explore GrainGenes <ExternalLink className="h-4 w-4" /></a>
          <a className="btn text-sm" href={GG_BROWSERS} target="_blank" rel="noreferrer">Genome browsers <ExternalLink className="h-4 w-4" /></a>
        </div>
      </div>
    </section>
  )
}
