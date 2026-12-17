import { ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { loadIdStudies, loadVerifiedAccessions, markerLinks } from '../lib/externalLinks'

const SHOWN = 4

/**
 * A record's associated markers, each a hyperlink: GenBank accessions to NCBI
 * Nucleotide (only those verified as Triticeae records), base-pair intervals and
 * position-named SNPs to Ensembl Plants; other marker names are shown as text.
 */
export default function MarkerCell({ value, chromosome, reference }: { value?: string | null; chromosome?: string; reference?: string }) {
  const [ok, setOk] = useState<Set<string> | null>(null)
  useEffect(() => { let live = true; loadVerifiedAccessions().then((v) => live && setOk(v)); return () => { live = false } }, [])
  const [ids, setIds] = useState<Set<string> | null>(null)
  useEffect(() => { let live = true; loadIdStudies().then((v) => live && setIds(v)); return () => { live = false } }, [])
  const links = markerLinks(value, chromosome, ok ?? undefined, !!reference && !!ids?.has(reference.trim()))
  if (!links.length) return <span className="text-wheat-300" aria-label="not reported">—</span>
  return (
    <span className="inline-flex max-w-[28rem] flex-wrap items-center gap-x-2 gap-y-0.5" title={String(value ?? '')}>
      {links.slice(0, SHOWN).map((l, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {l.url ? (
            <a href={l.url} target="_blank" rel="noreferrer" title={l.title}
               className="inline-flex items-center gap-1 underline decoration-wheat-300 underline-offset-2 hover:decoration-wheat-700">
              {l.label} <ExternalLink className="h-3 w-3 flex-shrink-0 text-wheat-400" />
            </a>
          ) : <span>{l.label}</span>}
          {l.ncbi && (
            <a href={l.ncbi} target="_blank" rel="noreferrer" title={`Search ${l.label} in NCBI Nucleotide`}
               className="rounded border border-wheat-200 px-1 text-[10px] font-medium text-wheat-600 hover:bg-wheat-100">NCBI</a>
          )}
        </span>
      ))}
      {links.length > SHOWN && <span className="text-xs text-wheat-500">+{links.length - SHOWN} more</span>}
    </span>
  )
}
