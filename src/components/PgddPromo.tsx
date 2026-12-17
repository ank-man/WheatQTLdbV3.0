import { ExternalLink } from 'lucide-react'
import { PGDD, pgddDotplotUrl, pgddRiparianUrl } from '../lib/externalLinks'

const logo = `${import.meta.env.BASE_URL}images/logos/pgdd.png`

/**
 * PGDD 2.0 (Plant Genome Duplication Database), the companion resource for synteny and gene duplication.
 * variant "band": full-width block for the home page; "inline": a compact card for analysis pages.
 */
export default function PgddPromo({ variant = 'inline', context }: { variant?: 'band' | 'inline'; context?: string }) {
  if (variant === 'inline') {
    return (
      <aside className="flex flex-wrap items-center gap-3 rounded-xl border border-green-200 bg-gradient-to-r from-green-50 to-white px-4 py-3 text-sm">
        <img src={logo} alt="PGDD 2.0" className="h-8 w-auto" loading="lazy" />
        <p className="min-w-[16rem] flex-1 text-wheat-800">
          {context ?? 'Follow a wheat region or gene across related genomes:'} synteny and gene duplication of bread wheat with durum, <i>T. urartu</i>, einkorn, rice and 2,300+ plant genomes in <strong>PGDD 2.0</strong>.
        </p>
        <a className="btn px-2.5 py-1 text-xs" href={pgddDotplotUrl('Tritu')} target="_blank" rel="noreferrer">Wheat vs durum dot plot <ExternalLink className="h-3 w-3" /></a>
        <a className="btn-primary px-2.5 py-1 text-xs" href={PGDD} target="_blank" rel="noreferrer">Open PGDD 2.0 <ExternalLink className="h-3 w-3" /></a>
      </aside>
    )
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-green-200 bg-gradient-to-br from-green-50 via-white to-amber-50">
      <div className="grid items-center gap-6 p-6 sm:p-8 md:grid-cols-[auto_1fr_auto]">
        <a href={PGDD} target="_blank" rel="noreferrer" className="justify-self-center"><img src={logo} alt="PGDD 2.0 — Plant Genome Duplication Database" className="h-20 w-auto" loading="lazy" /></a>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-green-700">Companion resource</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-wheat-900">From QTL to synteny with PGDD 2.0</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-wheat-700">
            Every wheat gene in WheatQTLdb links to its locus page in the <strong>Plant Genome Duplication Database</strong>:
            duplication type, sequences, and collinear blocks with durum wheat, <i>T. urartu</i>, einkorn, rice and more than
            2,300 plant genomes. Use it to see whether a QTL region is conserved across the Triticeae, find homoeologs and
            paralogs of a candidate gene, or trace whole-genome duplications.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {[['Tritu', 'durum'], ['Triur', 'T. urartu'], ['Osat', 'rice']].map(([c, n]) => (
              <span key={c} className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-white px-2.5 py-1">
                Bread wheat vs {n}:
                <a className="underline" href={pgddDotplotUrl(c)} target="_blank" rel="noreferrer">dot plot</a>
                <a className="underline" href={pgddRiparianUrl(c)} target="_blank" rel="noreferrer">riparian</a>
              </span>
            ))}
          </div>
        </div>
        <a className="btn-primary justify-self-start md:justify-self-end" href={PGDD} target="_blank" rel="noreferrer">Explore PGDD 2.0 <ExternalLink className="h-4 w-4" /></a>
      </div>
    </section>
  )
}
