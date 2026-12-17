import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { PGDD_PARTNERS, loadPgdd, pgddDotplotUrl, pgddGeneUrl, pgddRiparianUrl } from '../lib/externalLinks'

/**
 * Links to PGDD 2.0: the gene's locus page (duplication type, sequences) and wheat-vs-relative synteny
 * viewers (dot plot, riparian) with the two genomes preselected.
 */
export default function PgddLinks({ gene, compact = false }: { gene?: string; compact?: boolean }) {
  const [ready, setReady] = useState(false)
  useEffect(() => { let live = true; loadPgdd().then(() => live && setReady(true)); return () => { live = false } }, [])
  const url = gene && ready ? pgddGeneUrl(gene) : null
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span className="font-semibold text-wheat-700" title="Plant Genome Duplication Database 2.0">PGDD 2.0:</span>
      {url && <a className="btn px-2 py-0.5 text-xs" href={url} target="_blank" rel="noreferrer" title="Locus page: duplication type, protein and coding sequence">Locus page <ExternalLink className="h-3 w-3" /></a>}
      <span className="text-wheat-600">synteny with</span>
      {PGDD_PARTNERS.map(([code, name]) => (
        <span key={code} className="inline-flex items-center gap-1 rounded border border-wheat-200 px-1.5 py-0.5">
          <span title={name}>{compact ? name.split(' (')[0] : name}</span>
          <a className="underline" href={pgddDotplotUrl(code)} target="_blank" rel="noreferrer" title={`Dot plot: bread wheat vs ${name}`}>dot plot</a>
          <a className="underline" href={pgddRiparianUrl(code)} target="_blank" rel="noreferrer" title={`Riparian plot: bread wheat vs ${name}`}>riparian</a>
        </span>
      ))}
    </div>
  )
}
