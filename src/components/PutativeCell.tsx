import { useEffect, useState } from 'react'
import { openGene } from './ExprProfile'
import PgddGeneBadge from './PgddGeneBadge'
import { dataUrl } from '../lib/dataUrl'

type Table = { genes: string[]; names: string[]; records: Record<string, [number, number, string][]>; top: number; min_score: number }
let table: Table | null = null
let pending: Promise<Table> | null = null
export function loadPutative(): Promise<Table> {
  if (table) return Promise.resolve(table)
  pending ??= fetch(dataUrl(`putative_candidates.json`)).then((r) => r.json()).then((j) => (table = j as Table))
  return pending
}

const FLAG = { E: 'expressed in the trait tissues', P: 'preferentially expressed there', F: 'annotation matches the trait', C: 'reported candidate in WheatQTLdb' } as const

/**
 * Putative candidate genes by position (scripts/build_putative_candidates.py): the top-ranked genes inside the
 * record's physical interval, scored as on the ranked-genes view. Computed suggestions, not reported by the study.
 */
export default function PutativeCell({ id }: { id: string }) {
  const [t, setT] = useState<Table | null>(table)
  useEffect(() => { if (!table) loadPutative().then(setT).catch(() => {}) }, [])
  if (!t) return <span className="inline-block h-3 w-16 animate-pulse rounded bg-wheat-100" />
  const v = t.records[id]
  if (!v) return <span className="text-wheat-300" title="No physical interval, or no gene inside scores 2 or more">—</span>
  return (
    <span className="flex min-w-[15rem] max-w-[24rem] flex-col gap-0.5">
      {v.map(([gi, s, fl]) => {
        const g = t.genes[gi]
        const why = fl.split('').map((c, i) => (c === '-' ? null : FLAG['EPFC'[i] as keyof typeof FLAG])).filter(Boolean).join('; ')
        return (
          <span key={gi} className="flex flex-wrap items-center gap-1 text-xs">
            <button type="button" className="font-mono underline decoration-wheat-300 hover:decoration-wheat-800" onClick={() => openGene(g)} title={`Gene card · score ${s}/4: ${why}`}>{g}</button>
            <span className="rounded bg-green-50 px-1 text-[10px] font-semibold text-green-800" title={`score ${s} of 4: ${why}`}>{s}·{fl.replace(/-/g, '')}</span>
            <PgddGeneBadge id={g} />
            {t.names[gi] && <span className="w-full truncate text-[11px] text-wheat-600" title={t.names[gi]}>{t.names[gi]}</span>}
          </span>
        )
      })}
    </span>
  )
}
