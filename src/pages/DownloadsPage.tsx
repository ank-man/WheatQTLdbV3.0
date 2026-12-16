import { useEffect, useState } from 'react'
import PageHero from '../components/PageHero'
import AsyncBoundary from '../components/AsyncBoundary'

type FileEntry = { group: string; title: string; path: string; description: string; rows: number; columns: number; bytes: number }

const size = (b: number) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} kB`)

/** Every table of the database as a CSV file (adapted from CottonQTLome). */
export default function DownloadsPage() {
  const base = `${import.meta.env.BASE_URL}data/`
  const [files, setFiles] = useState<FileEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch(`${base}downloads.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j) => setFiles(j.files))
      .catch((e) => setError(String(e)))
  }, [base])
  const groups = files ? [...new Set(files.map((f) => f.group))] : []
  return (
    <div>
      <PageHero
        eyebrow="Data"
        title="Downloads"
        subtitle="Every table in WheatQTLdb as a CSV file that opens in Excel, R (read.csv) or Python (pandas). Each record names its source paper."
        variant="side"
      />
      <AsyncBoundary loading={!files && !error} error={error}>
        {files && (
          <div className="space-y-8">
            {groups.map((g) => (
              <section key={g}>
                <h2 className="mb-2 text-lg font-semibold text-wheat-900">{g}</h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-wheat-300 text-left text-wheat-600">
                        <th className="py-2 pr-4 font-medium">File</th>
                        <th className="py-2 pr-4 font-medium">Content</th>
                        <th className="py-2 pr-4 text-right font-medium">Rows</th>
                        <th className="py-2 text-right font-medium">Size</th>
                      </tr>
                    </thead>
                    <tbody>
                      {files.filter((f) => f.group === g).map((f) => (
                        <tr key={f.path} className="border-b border-wheat-200 align-top">
                          <td className="w-60 py-2 pr-4">
                            <a className="underline" href={`${base}${f.path}`} download={`wheatqtldb_${f.path}`}>{f.title}</a>
                          </td>
                          <td className="py-2 pr-4 text-wheat-700">{f.description}</td>
                          <td className="py-2 pr-4 text-right tabular-nums">{f.rows.toLocaleString()}</td>
                          <td className="py-2 text-right tabular-nums text-wheat-600">{size(f.bytes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
            <p className="text-sm text-wheat-700">
              Column definitions are given on each data page (hover a column's help icon). Please cite the original
              studies, which every record names, together with WheatQTLdb.
            </p>
          </div>
        )}
      </AsyncBoundary>
    </div>
  )
}
