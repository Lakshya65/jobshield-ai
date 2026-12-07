import { ChevronLeft, ChevronRight, ListChecks, Plug, ScanLine, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useNavigate, useSearchParams } from 'react-router-dom'
import JobCard from '../components/JobCard'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { Button, EmptyState, ErrorState, PageHeader } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { Job, Paged } from '../lib/types'
import { cn } from '../lib/utils'

interface Facets {
  locations: string[]
  job_types: string[]
  platforms: { slug: string; name: string }[]
  counts: Record<string, number>
}

const RISK_TABS = [
  { id: 'all', label: 'All Jobs' },
  { id: 'safe', label: 'Safe' },
  { id: 'suspicious', label: 'Suspicious' },
  { id: 'high', label: 'High Risk' },
  { id: 'pending', label: 'Not scanned' },
]

export default function Jobs() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [data, setData] = useState<Paged<Job> | null>(null)
  const [facets, setFacets] = useState<Facets | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scanningAll, setScanningAll] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [q, setQ] = useState(params.get('q') ?? '')

  const risk = params.get('risk') ?? 'all'
  const sort = params.get('sort') ?? 'recent'
  const page = Number(params.get('page') ?? 1)

  const update = (k: string, v: string | null) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v)
    else p.delete(k)
    if (k !== 'page') p.delete('page')
    setParams(p)
  }

  const load = useCallback(() => {
    setError(null)
    const qs = new URLSearchParams(params)
    if (!qs.get('risk')) qs.set('risk', 'all')
    Promise.all([api.get(`/api/jobs?${qs.toString()}`), api.get('/api/jobs/facets')])
      .then(([j, f]) => {
        setData(j.data)
        setFacets(f.data)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [params])
  useEffect(load, [load])

  const scanAll = async () => {
    setScanningAll(true)
    try {
      const { data: r } = await api.post('/api/jobs/scan-new')
      if (r.scanned === 0) toast('No new jobs to scan', { icon: '✅' })
      else toast.success(`Scanned ${r.scanned} · ${r.high_risk} high-risk · ${r.suspicious} suspicious`)
      load()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setScanningAll(false)
    }
  }

  const rescan = async (j: Job) => {
    setBusyId(j.id)
    try {
      const { data: r } = await api.post(`/api/jobs/${j.id}/scan`)
      setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === j.id ? r : x)) } : d))
      toast.success(`${j.title}: ${r.risk_score}/100`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (j: Job) => {
    if (!confirm(`Remove "${j.title}" from your monitor?`)) return
    try {
      await api.delete(`/api/jobs/${j.id}`)
      toast.success('Removed')
      load()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  return (
    <>
      <PageHeader
        icon={ListChecks}
        title="Unified Job Monitor"
        subtitle="Every opportunity imported from your job boards, scored for fraud risk in one place."
        actions={
          <Button icon={ScanLine} loading={scanningAll} onClick={scanAll}>
            Scan All New Jobs{facets?.counts.pending ? ` (${facets.counts.pending})` : ''}
          </Button>
        }
      />

      <div className="card mb-5 space-y-4 p-4">
        <div className="segmented">
          {RISK_TABS.map((t) => (
            <button key={t.id} onClick={() => update('risk', t.id === 'all' ? null : t.id)} className={cn('tab', risk === t.id && 'tab-active')}>
              {t.label}
              {facets && <span className="ml-1.5 tabular-nums text-xs text-fg3">{facets.counts[t.id] ?? 0}</span>}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <form
            className="relative lg:col-span-2"
            onSubmit={(e) => {
              e.preventDefault()
              update('q', q.trim() || null)
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg3" />
            <input className="input pl-9" placeholder="Search title or company…" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <select className="input" value={params.get('platform') ?? ''} onChange={(e) => update('platform', e.target.value || null)} aria-label="Platform">
            <option value="">All platforms</option>
            {facets?.platforms.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
          <select className="input" value={params.get('location') ?? ''} onChange={(e) => update('location', e.target.value || null)} aria-label="Location">
            <option value="">All locations</option>
            {facets?.locations.map((l) => <option key={l}>{l}</option>)}
          </select>
          <div className="flex gap-2">
            <select className="input" value={params.get('job_type') ?? ''} onChange={(e) => update('job_type', e.target.value || null)} aria-label="Job type">
              <option value="">All types</option>
              {facets?.job_types.map((l) => <option key={l}>{l}</option>)}
            </select>
            <select className="input" value={sort} onChange={(e) => update('sort', e.target.value)} aria-label="Sort">
              <option value="recent">Recently posted</option>
              <option value="risk_desc">Highest risk</option>
              <option value="risk_asc">Lowest risk</option>
              <option value="company">Company name</option>
            </select>
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <LoadingSkeleton variant="table" />
      ) : data.items.length === 0 ? (
        <div className="card">
          {facets?.counts.all ? (
            <EmptyState icon={Search} title="No jobs match these filters" message="Try clearing a filter or searching for something else." action={<Button variant="outline" onClick={() => setParams(new URLSearchParams())}>Clear filters</Button>} />
          ) : (
            <EmptyState icon={Plug} title="No imported jobs yet" message="Connect a job board or import a CSV to start monitoring opportunities." action={<Button icon={Plug} onClick={() => navigate('/job-boards')}>Go to My Job Boards</Button>} />
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            {data.items.map((j) => (
              <JobCard key={j.id} job={j} onRescan={rescan} onDelete={remove} busy={busyId === j.id} />
            ))}
          </div>
          {pages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3 text-sm text-fg2">
              <Button size="sm" variant="ghost" icon={ChevronLeft} disabled={page <= 1} onClick={() => update('page', String(page - 1))}>Prev</Button>
              Page {page} of {pages}
              <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => update('page', String(page + 1))}>
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </>
      )}
    </>
  )
}
