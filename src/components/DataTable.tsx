import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
  VisibilityState,
  useReactTable,
} from '@tanstack/react-table'
import { ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Columns3, Download, HelpCircle, Link2, Search } from 'lucide-react'
import { downloadCSV } from '../lib/csv'

interface Props<T extends object> {
  data: T[]
  columns: ColumnDef<T, any>[]
  filename?: string
  searchableKeys?: (keyof T)[]
  pageSize?: number
  /** Wrap long text in every cell instead of keeping each row on one line. Per column: meta: { wrap: true }. */
  wrap?: boolean
}

export default function DataTable<T extends object>({
  data,
  columns,
  filename = 'data.csv',
  searchableKeys,
  pageSize = 25,
  wrap = false,
}: Props<T>) {
  // The table's own search box is kept in the URL (?find=), so a filtered table can be bookmarked or shared.
  const [params, setParams] = useSearchParams()
  const [globalFilter, setGlobalFilter] = useState(() => params.get('find') ?? '')
  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(window.location.search)
      if (globalFilter) next.set('find', globalFilter); else next.delete('find')
      if (next.toString() !== new URLSearchParams(window.location.search).toString()) setParams(next, { replace: true })
    }, 300)
    return () => clearTimeout(t)
  }, [globalFilter, setParams])
  const [sorting, setSorting] = useState<SortingState>([])
  // Hidden columns are remembered per table (by its download name) in this browser.
  const visKey = `wqdb-cols:${filename}`
  const [visibility, setVisibility] = useState<VisibilityState>(() => {
    try { return JSON.parse(localStorage.getItem(visKey) || '{}') } catch { return {} }
  })
  useEffect(() => { try { localStorage.setItem(visKey, JSON.stringify(visibility)) } catch { /* private mode */ } }, [visKey, visibility])
  const [colMenu, setColMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!colMenu) return
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setColMenu(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [colMenu])

  // Every word must appear somewhere in the row ("drought 2B" = drought records on 2B), in any field.
  const filtered = useMemo(() => {
    const words = globalFilter.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return data
    const keys = searchableKeys ?? (Object.keys(data[0] ?? {}) as (keyof T)[])
    return data.filter((row) => {
      const blob = keys.map((k) => String((row as any)[k] ?? '')).join(' ').toLowerCase()
      return words.every((w) => blob.includes(w))
    })
  }, [data, globalFilter, searchableKeys])

  const table = useReactTable({
    data: filtered,
    columns,
    // An empty cell reads as a broken row, so a column with no renderer of its
    // own shows a dash where the source recorded nothing.
    defaultColumn: {
      cell: ({ getValue }) => {
        const v = getValue()
        return v === null || v === undefined || String(v).trim() === ''
          ? <span className="text-wheat-300" aria-label="not reported">—</span>
          : String(v)
      },
    },
    state: { sorting, columnVisibility: visibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setVisibility,
    autoResetPageIndex: true,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-wheat-500" />
          <input
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Filter these rows: every word must match (e.g. drought 2B)…"
            className="input pl-8"
          />
        </div>
        <span className="badge">{filtered.length.toLocaleString()} rows</span>
        <span className="hidden text-xs text-wheat-500 sm:inline">Hover a column's <HelpCircle className="inline h-3 w-3 align-text-bottom" /> for its definition</span>
        <div className="relative" ref={menuRef}>
          <button className="btn" onClick={() => setColMenu((v) => !v)} aria-expanded={colMenu} title="Show or hide columns">
            <Columns3 className="h-4 w-4" /> Columns
          </button>
          {colMenu && (
            <div className="absolute right-0 z-20 mt-1 max-h-80 w-56 overflow-auto rounded-lg border border-wheat-200 bg-white p-2 shadow-lg">
              {table.getAllLeafColumns().map((c) => {
                const h = c.columnDef.header
                const label = typeof h === 'string' ? h : (c.columnDef as any).accessorKey ?? c.id
                return (
                  <label key={c.id} className="flex items-center gap-2 px-1 py-0.5 text-sm">
                    <input type="checkbox" checked={c.getIsVisible()} onChange={c.getToggleVisibilityHandler()} /> {String(label).replace(/_/g, ' ')}
                  </label>
                )
              })}
              <button className="mt-1 w-full rounded px-1 py-0.5 text-left text-xs text-wheat-600 hover:bg-wheat-50" onClick={() => setVisibility({})}>Show all</button>
            </div>
          )}
        </div>
        <button className="btn" title="Copy a link to this view (filters included)"
          onClick={() => { navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }) }}>
          <Link2 className="h-4 w-4" /> {copied ? 'Copied' : 'Link'}
        </button>
        <button
          className="btn"
          onClick={() => downloadCSV(filename, filtered)}
          disabled={!filtered.length}
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      <div className="max-h-[75vh] overflow-auto rounded-lg border border-wheat-200">
        <table className="min-w-full divide-y divide-wheat-200 text-sm">
          <thead className="sticky top-0 z-10 bg-wheat-100 shadow-[0_1px_0_0_theme(colors.wheat.200)]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th
                    key={h.id}
                    className="cursor-pointer whitespace-nowrap px-3 py-2 text-left font-semibold text-wheat-800"
                    onClick={h.column.getToggleSortingHandler()}
                  >
                    <span className="inline-flex items-center gap-1">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {h.column.getCanSort() && <ArrowUpDown className="h-3 w-3 opacity-50" />}
                      {h.column.getIsSorted() === 'asc' && ' ▲'}
                      {h.column.getIsSorted() === 'desc' && ' ▼'}
                    </span>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-wheat-100 bg-white">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="hover:bg-wheat-50">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className={`px-3 py-2 align-top ${wrap || (cell.column.columnDef.meta as { wrap?: boolean } | undefined)?.wrap
                    ? 'min-w-[12rem] max-w-[30rem] whitespace-normal break-words' : 'whitespace-nowrap'}`}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
            {!table.getRowModel().rows.length && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center text-wheat-600">
                  No matching records.{globalFilter && <> <button className="underline" onClick={() => setGlobalFilter('')}>Clear the filter “{globalFilter}”</button></>}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div>
          Page {table.getState().pagination.pageIndex + 1} of {(table.getPageCount() || 1).toLocaleString()}
          {filtered.length > 0 && <span className="text-wheat-500"> · rows {(table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1).toLocaleString()}–{Math.min(filtered.length, (table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize).toLocaleString()} of {filtered.length.toLocaleString()}</span>}
        </div>
        <div className="flex items-center gap-2">
          <select
            className="input w-auto"
            value={table.getState().pagination.pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
          >
            {[10, 25, 50, 100, 250].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
          <button className="btn" onClick={() => table.setPageIndex(0)} disabled={!table.getCanPreviousPage()} aria-label="First page">
            <ChevronsLeft className="h-4 w-4" />
          </button>
          <button className="btn" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button className="btn" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page">
            <ChevronRight className="h-4 w-4" />
          </button>
          <button className="btn" onClick={() => table.setPageIndex(table.getPageCount() - 1)} disabled={!table.getCanNextPage()} aria-label="Last page">
            <ChevronsRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
