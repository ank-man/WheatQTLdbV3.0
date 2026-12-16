import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { recordRegion, regionText } from '../lib/expression'

/**
 * "Genes" link from a QTL / MetaQTL row to the expression heatmap of the genes
 * in its physical interval. Shown only when the record has a base-pair (or Mb)
 * interval no wider than 30 Mb that fits on the chromosome; cM positions get a dash.
 */
export default function ExpressionLink({ chromosome, label, fields }: { chromosome?: string; label: string; fields: (string | undefined)[] }) {
  const r = recordRegion(chromosome, ...fields)
  if (!r) return <span className="text-wheat-300" aria-label="no physical interval">—</span>
  const to = `/expression?region=${encodeURIComponent(regionText(r))}&label=${encodeURIComponent(label)}`
  return (
    <Link to={to} className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-wheat-200 px-1.5 py-0.5 text-xs text-wheat-700 hover:bg-wheat-100"
      title={`Expression of the genes in ${r.chr}:${(r.start / 1e6).toFixed(2)}–${(r.end / 1e6).toFixed(2)} Mb`}>
      <BarChart3 className="h-3 w-3" /> Genes
    </Link>
  )
}
