import { History as HistoryIcon, ScanSearch, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import LoadingSkeleton from '../components/LoadingSkeleton'
import RiskScoreBadge from '../components/RiskScoreBadge'
import { Button, EmptyState, ErrorState, PageHeader } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { Paged, ScanSummary } from '../lib/types'
import { cn, fmtDate, SOURCE_LABEL } from '../lib/utils'

export default function History() {
  const [data, setData] = useState<Paged<ScanSummary> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [level, setLevel] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const navigate = useNavigate()

  const load = useCallback(() => {
    setError(null)
    const p = new URLSearchParams({ page: String(page), page_size: '20' })
    if (level) p.set('risk_level', level)
    if (q) p.set('q', q)
    api.get(`/api/scans?${p}`).then((r) => setData(r.data)).catch((e) => setError(errorMessage(e)))
  }, [page, level, q])
  useEffect(load, [load])

  return (
    <>
      <PageHeader icon={HistoryIcon} title="Scan history" subtitle="All analyses you've run, newest first." actions={<Button icon={ScanSearch} onClick={() => navigate('/scan')}>New scan</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg3" />
          <input className="input pl-9" placeholder="Search…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        </div>
        <div className="segmented">
        {['', 'low', 'moderate', 'high', 'very_high'].map((l) => (
          <button key={l} onClick={() => { setLevel(l); setPage(1) }} className={cn('tab', level === l && 'tab-active')}>
            {l ? l.replace('_', ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'All'}
          </button>
        ))}
        </div>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <LoadingSkeleton variant="table" />
      ) : data.items.length === 0 ? (
        <div className="card"><EmptyState icon={ScanSearch} title="No scans found" message="Run a scan to see it here." /></div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-black/[0.06]">
              <tr>
                <th className="table-head">Listing</th>
                <th className="table-head">Source</th>
                <th className="table-head">Date</th>
                <th className="table-head text-right">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06]">
              {data.items.map((s) => (
                <tr key={s.id} className="transition hover:bg-black/[0.03]">
                  <td className="table-cell">
                    <Link to={`/reports/${s.id}`} className="font-medium text-fg hover:text-brand-700">{s.title}</Link>
                    <p className="text-xs text-fg3">{s.company_name ?? '—'}</p>
                  </td>
                  <td className="table-cell text-fg2">{SOURCE_LABEL[s.source_type] ?? s.source_type}</td>
                  <td className="table-cell text-fg2">{fmtDate(s.created_at)}</td>
                  <td className="table-cell text-right"><RiskScoreBadge level={s.risk_level} score={s.risk_score} size="sm" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-black/[0.06] px-4 py-3 text-sm text-fg2">
            <span>{data.total} scan(s)</span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button>
              <Button size="sm" variant="ghost" disabled={page * data.page_size >= data.total} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
