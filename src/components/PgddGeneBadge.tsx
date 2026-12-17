import { useEffect, useState } from 'react'
import { loadPgdd, pgddGeneUrl } from '../lib/externalLinks'

/** Small "PGDD" badge beside a gene id: opens the gene's locus page in PGDD 2.0 (synteny, duplication type). */
export default function PgddGeneBadge({ id }: { id: string }) {
  const [ready, setReady] = useState(false)
  useEffect(() => { let live = true; loadPgdd().then(() => live && setReady(true)); return () => { live = false } }, [])
  const v11 = id.trim().replace(/^\((?:HC|LC)\)\s*/i, '').replace(/\.\d+$/, '').replace(/^(TraesCS(?:[1-7][ABD]|U))01G/i, '$102G')
  const url = ready && /^TraesCS[1-7][ABD]02G\d{6}$/i.test(v11) ? pgddGeneUrl(v11) : null
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
      className="ml-1 inline-flex items-center rounded border border-green-300 bg-green-50 px-1 font-sans text-[10px] font-semibold leading-4 text-green-800 hover:bg-green-100"
      title={`Open ${v11} in PGDD 2.0: locus page, duplication type and synteny`}>PGDD</a>
  )
}
