import { FileUp, Info, Link2, Plug, Plus, Rss, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import IntegrationCard, { PlatformMark } from '../components/IntegrationCard'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { Banner, Button, ErrorState, Field, Modal, PageHeader, Toggle } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { Board } from '../lib/types'
import { cn } from '../lib/utils'

const INTERVALS = [
  { v: 60, l: 'Every hour' },
  { v: 360, l: 'Every 6 hours' },
  { v: 720, l: 'Every 12 hours' },
  { v: 1440, l: 'Daily' },
  { v: 10080, l: 'Weekly' },
]

export default function JobBoards() {
  const [boards, setBoards] = useState<Board[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [connectBoard, setConnectBoard] = useState<Board | null>(null)
  const [configBoard, setConfigBoard] = useState<Board | null>(null)
  const [importBoard, setImportBoard] = useState<Board | null>(null)
  const [manualOpen, setManualOpen] = useState(false)

  const load = useCallback(() => {
    setError(null)
    api.get('/api/integrations/boards').then((r) => setBoards(r.data)).catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])

  const replace = (b: Board) => setBoards((bs) => bs?.map((x) => (x.slug === b.slug ? b : x)) ?? null)

  const disconnect = async (b: Board) => {
    if (!confirm(`Disconnect ${b.name}? Stored tokens are deleted. Imported jobs stay in your monitor.`)) return
    try {
      const { data } = await api.post(`/api/integrations/${b.slug}/disconnect`)
      replace(data)
      toast.success(`${b.name} disconnected`)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const sync = async (b: Board) => {
    const t = toast.loading(`Syncing ${b.name}…`)
    try {
      const { data } = await api.post(`/api/integrations/${b.slug}/sync`)
      replace(data)
      toast.success(`${data.sync_result.created} new listing(s) imported`, { id: t })
    } catch (e) {
      toast.error(errorMessage(e), { id: t })
      load()
    }
  }

  return (
    <>
      <PageHeader
        icon={Plug}
        title="My Job Boards"
        subtitle="Connect job sources you're authorised to use. Imported listings are scanned automatically and appear in the Job Monitor."
        actions={<Button icon={Plus} variant="secondary" onClick={() => setManualOpen(true)}>Add listing manually</Button>}
      />
      <Banner icon={Info}>
        JobShield never scrapes job boards or asks for your job-board password. Platforms without a public API are marked <strong>Integration Pending</strong> or{' '}
        <strong>Manual Import Available</strong>. Use CSV import or add listings manually for those.
      </Banner>
      <div className="mt-6">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !boards ? (
          <LoadingSkeleton />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {boards.map((b) => (
              <IntegrationCard key={b.slug} board={b} onConnect={setConnectBoard} onConfigure={setConfigBoard} onDisconnect={disconnect} onImport={setImportBoard} onSync={sync} />
            ))}
          </div>
        )}
      </div>
      <ConnectModal board={connectBoard} onClose={() => setConnectBoard(null)} onDone={(b) => { replace(b); setConnectBoard(null) }} />
      <ConfigModal board={configBoard} onClose={() => setConfigBoard(null)} onDone={(b) => { replace(b); setConfigBoard(null) }} />
      <ImportModal board={importBoard} onClose={() => setImportBoard(null)} onDone={(b) => { replace(b); setImportBoard(null) }} />
      <ManualJobModal open={manualOpen} boards={boards ?? []} onClose={() => setManualOpen(false)} onDone={load} />
    </>
  )
}

function ConnectModal({ board, onClose, onDone }: { board: Board | null; onClose: () => void; onDone: (b: Board) => void }) {
  const [method, setMethod] = useState('csv')
  const [feedUrl, setFeedUrl] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (board) setMethod(board.methods.includes('feed') ? 'feed' : board.methods.includes('csv') ? 'csv' : board.methods[0])
  }, [board])
  if (!board) return null
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { data } = await api.post(`/api/integrations/${board.slug}/connect`, { method, feed_url: method === 'feed' ? feedUrl : undefined })
      if (data.message) toast(data.message, { icon: '⏳', duration: 6000 })
      else if (data.sync_result) toast.success(data.sync_result.error ? `Connected, but first sync failed: ${data.sync_result.error}` : `Connected · ${data.sync_result.created} listing(s) imported`)
      else toast.success(`${board.name} connected`)
      onDone(data)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }
  const OPTIONS: Record<string, { title: string; desc: string; icon: typeof Plug }> = {
    oauth: { title: 'Sign in with OAuth', desc: board.api_configured ? 'Authorise via the platform.' : 'Requires partner API credentials on the server. Not available yet.', icon: Plug },
    api: { title: 'Official API', desc: board.api_configured ? 'Uses the server’s configured API access.' : 'Requires partner API approval. Not available yet.', icon: Plug },
    feed: { title: 'RSS / Atom / JSON job feed', desc: 'Sync a public job feed on a schedule (e.g. a company careers feed).', icon: Rss },
    csv: { title: 'CSV import', desc: 'Upload a spreadsheet of listings you exported or collected.', icon: FileUp },
    url: { title: 'Manual URL submission', desc: 'Add listings one at a time from the scanner or manual form.', icon: Link2 },
  }
  return (
    <Modal open={!!board} onClose={onClose} title={`Connect ${board.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl bg-canvas p-3">
          <PlatformMark slug={board.slug} size={36} />
          <p className="text-xs text-fg2">{board.status_note}</p>
        </div>
        <div className="space-y-2">
          {board.methods.map((m) => {
            const o = OPTIONS[m]
            return (
              <button type="button" key={m} onClick={() => setMethod(m)} className={cn('flex w-full items-start gap-3 rounded-xl border p-3 text-left transition', method === m ? 'border-brand-600/50 bg-brand-500/10' : 'border-black/10 hover:border-black/[0.14]')}>
                <o.icon className="mt-0.5 h-4 w-4 text-brand-700" />
                <div>
                  <p className="text-sm font-semibold text-fg">{o.title}</p>
                  <p className="text-xs text-fg2">{o.desc}</p>
                </div>
              </button>
            )
          })}
        </div>
        {method === 'feed' && (
          <Field label="Feed URL" hint="Only use feeds you're permitted to access.">
            <input className="input" type="url" required value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} placeholder="https://company.com/careers/feed.xml" />
          </Field>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={loading}>{method === 'oauth' || method === 'api' ? 'Request access' : 'Connect'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function ConfigModal({ board, onClose, onDone }: { board: Board | null; onClose: () => void; onDone: (b: Board) => void }) {
  const [autoScan, setAutoScan] = useState(true)
  const [interval, setIntervalV] = useState<number | null>(null)
  const [feedUrl, setFeedUrl] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (board?.integration) {
      setAutoScan(board.integration.auto_scan)
      setIntervalV(board.integration.sync_interval_minutes)
      setFeedUrl(board.integration.feed_url ?? '')
    }
  }, [board])
  if (!board?.integration) return null
  const save = async () => {
    setLoading(true)
    try {
      const body: Record<string, unknown> = { auto_scan: autoScan }
      if (board.supports_scheduled_sync) body.sync_interval_minutes = interval
      if (board.integration?.method === 'feed' && feedUrl) body.feed_url = feedUrl
      const { data } = await api.patch(`/api/integrations/${board.slug}/config`, body)
      toast.success('Settings saved')
      onDone(data)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modal open onClose={onClose} title={`Configure ${board.name}`}>
      <div className="space-y-5">
        <Toggle checked={autoScan} onChange={setAutoScan} label="Automatically scan new listings on import / sync" />
        {board.supports_scheduled_sync ? (
          <Field label="Automatic sync interval">
            <select className="input" value={interval ?? ''} onChange={(e) => setIntervalV(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Manual only</option>
              {INTERVALS.map((i) => <option key={i.v} value={i.v}>{i.l}</option>)}
            </select>
          </Field>
        ) : (
          <Banner tone="warn">{board.name} doesn’t support scheduled synchronisation. Use CSV import whenever you have new listings.</Banner>
        )}
        {board.integration.method === 'feed' && (
          <Field label="Feed URL">
            <input className="input" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} />
          </Field>
        )}
        <p className="text-xs text-fg3">Connection method: <strong className="text-fg">{board.integration.method.toUpperCase()}</strong></p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={loading}>Save</Button>
        </div>
      </div>
    </Modal>
  )
}

function ImportModal({ board, onClose, onDone }: { board: Board | null; onClose: () => void; onDone: (b: Board) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [autoScan, setAutoScan] = useState(true)
  const [loading, setLoading] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  useEffect(() => setFile(null), [board])
  if (!board) return null
  const submit = async () => {
    if (!file) return toast.error('Choose a CSV file')
    setLoading(true)
    const fd = new FormData()
    fd.append('file', file)
    try {
      const { data } = await api.post(`/api/integrations/${board.slug}/import-csv?auto_scan=${autoScan}`, fd)
      toast.success(`${data.created} imported · ${data.duplicates} duplicate(s) skipped${data.scan ? ` · ${data.scan.high_risk} high-risk` : ''}`, { duration: 5000 })
      if (data.warnings?.length) toast(data.warnings.slice(0, 3).join('\n'), { icon: '⚠️' })
      onDone(data.board)
      if (data.created) navigate(`/jobs?platform=${board.slug}`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }
  const template = 'data:text/csv;charset=utf-8,' + encodeURIComponent('title,company,location,salary,type,description,url,email,date posted\nFrontend Intern,Example Labs,Pune,Rs 15000/month,Internship,"Build React components. Interview: 2 rounds.",https://example.com/jobs/1,hr@example.com,2026-12-01\n')
  return (
    <Modal open onClose={onClose} title={`Import ${board.name} listings`}>
      <div className="space-y-4">
        <p className="text-sm text-fg2">
          Upload a CSV with a header row. Recognised columns: <span className="tabular-nums text-xs text-fg">title, company, location, salary/stipend, type, description, url, email, date posted, id</span>.
        </p>
        <button type="button" onClick={() => ref.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-black/10 px-6 py-8 hover:border-brand-600/40">
          <Upload className="h-7 w-7 text-fg3" />
          <span className="text-sm text-fg">{file ? file.name : 'Choose CSV file'}</span>
        </button>
        <input ref={ref} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Toggle checked={autoScan} onChange={setAutoScan} label="Scan imported jobs immediately" />
        <div className="flex items-center justify-between gap-2">
          <a href={template} download="jobshield-import-template.csv" className="text-xs text-brand-700 hover:underline">Download template</a>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={submit} loading={loading} icon={FileUp}>Import</Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function ManualJobModal({ open, boards, onClose, onDone }: { open: boolean; boards: Board[]; onClose: () => void; onDone: () => void }) {
  const empty = { title: '', company_name: '', location: '', salary: '', employment_type: '', description: '', listing_url: '', recruiter_email: '', board_slug: '' }
  const [f, setF] = useState(empty)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ''))
      const { data } = await api.post('/api/integrations/manual-job', body)
      toast.success(`Added and scanned: ${data.risk_score}/100`)
      setF(empty)
      onClose()
      onDone()
      if (data.latest_scan_id) navigate(`/reports/${data.latest_scan_id}`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add a listing manually" width="max-w-2xl">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Job title *"><input className="input" required minLength={2} value={f.title} onChange={set('title')} /></Field>
        <Field label="Company"><input className="input" value={f.company_name} onChange={set('company_name')} /></Field>
        <Field label="Location"><input className="input" value={f.location} onChange={set('location')} /></Field>
        <Field label="Salary / stipend"><input className="input" value={f.salary} onChange={set('salary')} /></Field>
        <Field label="Employment type">
          <select className="input" value={f.employment_type} onChange={set('employment_type')}>
            <option value="">—</option>
            {['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Source platform">
          <select className="input" value={f.board_slug} onChange={set('board_slug')}>
            <option value="">Manual</option>
            {boards.filter((b) => b.is_enabled).map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="Listing URL"><input className="input" type="url" value={f.listing_url} onChange={set('listing_url')} /></Field>
        <Field label="Recruiter email"><input className="input" type="email" value={f.recruiter_email} onChange={set('recruiter_email')} /></Field>
        <div className="sm:col-span-2">
          <Field label="Description"><textarea className="input min-h-[120px]" value={f.description} onChange={set('description')} /></Field>
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={loading} icon={Plus}>Add & scan</Button>
        </div>
      </form>
    </Modal>
  )
}
