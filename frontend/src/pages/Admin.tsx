import {
  Activity,
  Brain,
  CheckCircle2,
  Flag,
  Paperclip,
  Plug,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldHalf,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import AdminStatsCard from '../components/AdminStatsCard'
import { PlatformMark } from '../components/IntegrationCard'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { tooltipStyle } from '../components/RiskScoreChart'
import { Banner, Button, EmptyState, ErrorState, Field, Modal, PageHeader, Toggle } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api, errorMessage, tokenStore } from '../lib/api'
import type { Board, FraudReport, User } from '../lib/types'
import { cn, fmtDate, timeAgo } from '../lib/utils'
import { ReportItem } from './Community'

type Tab = 'overview' | 'reports' | 'users' | 'integrations' | 'activity'

interface Stats {
  users: number
  active_users_7d: number
  jobs_scanned: number
  suspicious: number
  high_risk: number
  reports_total: number
  reports_pending: number
  reports_verified: number
  imported_jobs: number
  scan_trend: { date: string; scans: number }[]
  integration_activity: { board: string; connected: number; imported: number }[]
  analysis_modes: { mode: string; count: number }[]
}

interface ModelInfo {
  loaded: boolean
  meta: { version?: string; algorithm?: string; dataset?: string; is_demo_dataset?: boolean; metrics?: Record<string, number>; all_candidates?: Record<string, Record<string, number>>; n_train?: number; n_test?: number; note?: string; trained_at?: string }
  versions: { id: number; version: string; algorithm: string; dataset: string; is_demo_dataset: boolean; is_active: boolean; created_at: string }[]
}

export default function Admin() {
  const [tab, setTab] = useState<Tab>('overview')
  const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'reports', label: 'Report review', icon: Flag },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'integrations', label: 'Integrations', icon: Plug },
    { id: 'activity', label: 'Audit log', icon: ShieldHalf },
  ]
  return (
    <>
      <PageHeader icon={ShieldHalf} title="Admin Console" subtitle="Platform health, model performance, community report review and integration management." />
      <div className="segmented mb-8">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={cn('tab flex items-center gap-1.5', tab === t.id && 'tab-active')}>
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview goReports={() => setTab('reports')} />}
      {tab === 'reports' && <Reports />}
      {tab === 'users' && <UsersTab />}
      {tab === 'integrations' && <Integrations />}
      {tab === 'activity' && <AuditLog />}
    </>
  )
}

function Overview({ goReports }: { goReports: () => void }) {
  const [s, setS] = useState<Stats | null>(null)
  const [m, setM] = useState<ModelInfo | null>(null)
  const [health, setHealth] = useState<{ database_is_temporary?: boolean; smtp?: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => {
    Promise.all([api.get('/api/admin/stats'), api.get('/api/admin/model'), api.get('/api/health')])
      .then(([a, b, c]) => {
        setS(a.data)
        setM(b.data)
        setHealth(c.data)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])
  const reload = async () => {
    try {
      const { data } = await api.post('/api/admin/model/reload')
      toast.success(data.loaded ? `Model ${data.meta.version} loaded` : 'No model found')
      load()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!s || !m) return <LoadingSkeleton variant="page" />
  const metrics = m.meta.metrics ?? {}
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <AdminStatsCard label="Registered users" value={s.users} icon={Users} sub={`${s.active_users_7d} active in last 7 days`} />
        <AdminStatsCard label="Jobs scanned" value={s.jobs_scanned} icon={ScanSearch} sub={`${s.imported_jobs} imported listings`} accent="from-cyan-400/20" delay={0.05} />
        <AdminStatsCard label="Suspicious / high risk" value={`${s.suspicious} / ${s.high_risk}`} icon={ShieldAlert} accent="from-red-500/25" delay={0.1} />
        <AdminStatsCard label="User reports" value={s.reports_total} icon={Flag} sub={`${s.reports_pending} pending · ${s.reports_verified} verified`} accent="from-amber-400/20" delay={0.15} />
      </div>
      {health?.database_is_temporary && (
        <Banner tone="danger" icon={ShieldAlert}>
          No database is connected, so data is stored temporarily and will be lost. Connect a Postgres database (e.g. Neon from the Vercel Marketplace) and redeploy.
        </Banner>
      )}
      {health && !health.smtp && (
        <Banner tone="info">Email isn’t configured (SMTP_* variables), so password-reset and alert emails are not sent.</Banner>
      )}
      {s.reports_pending > 0 && (
        <Banner tone="warn" icon={Flag}>
          {s.reports_pending} community report(s) awaiting review.{' '}
          <button onClick={goReports} className="font-semibold underline">Review now</button>
        </Banner>
      )}
      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <h3 className="mb-4 text-[17px] font-semibold tracking-[-0.02em] text-fg">Scans – last 14 days</h3>
          <div className="h-60">
            <ResponsiveContainer>
              <AreaChart data={s.scan_trend.map((d) => ({ ...d, day: new Date(d.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }))}>
                <defs>
                  <linearGradient id="a" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0071e3" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#0071e3" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(0,0,0,.06)" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: '#86868b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#86868b', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area dataKey="scans" stroke="#0071e3" strokeWidth={2} fill="url(#a)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-5">
          <h3 className="mb-4 text-[17px] font-semibold tracking-[-0.02em] text-fg">Integration activity</h3>
          {s.integration_activity.length === 0 ? (
            <EmptyState icon={Plug} title="No activity" message="No users have connected boards yet." />
          ) : (
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={s.integration_activity} layout="vertical" barSize={12}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="board" width={110} tick={{ fill: '#6e6e73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(0,0,0,.03)' }} />
                  <Bar dataKey="connected" name="Connected users" fill="#5ac8fa" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="imported" name="Imported jobs" fill="#0071e3" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-fg"><Brain className="h-4 w-4 text-brand-700" /> ML model performance</h3>
          <Button size="sm" variant="outline" icon={RefreshCw} onClick={reload}>Reload model</Button>
        </div>
        {!m.loaded ? (
          <Banner tone="warn">No trained model is loaded. Run <code className="tabular-nums">python ml/train.py</code> on the server, then reload.</Banner>
        ) : (
          <>
            {m.meta.is_demo_dataset && <div className="mb-4"><Banner tone="warn">{m.meta.note}</Banner></div>}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {['accuracy', 'precision', 'recall', 'f1', 'roc_auc'].map((k) => (
                <div key={k} className="rounded-xl bg-canvas p-4 text-center">
                  <p className="tabular-nums text-2xl font-bold text-fg">{metrics[k] !== undefined ? (metrics[k] * 100).toFixed(1) + '%' : '—'}</p>
                  <p className="text-[12px] text-fg3">{k.replace('_', '-')}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-4 text-sm lg:grid-cols-2">
              <div className="rounded-xl bg-canvas p-4 text-fg">
                <p><span className="text-fg3">Active:</span> {m.meta.algorithm} · {m.meta.version}</p>
                <p><span className="text-fg3">Dataset:</span> {m.meta.dataset} ({m.meta.n_train} train / {m.meta.n_test} test)</p>
                <p><span className="text-fg3">Trained:</span> {fmtDate(m.meta.trained_at)}</p>
              </div>
              {m.meta.all_candidates && (
                <div className="overflow-x-auto rounded-xl bg-canvas p-2">
                  <table className="w-full text-xs">
                    <thead><tr><th className="table-head py-2">Candidate</th><th className="table-head py-2">F1</th><th className="table-head py-2">ROC-AUC</th></tr></thead>
                    <tbody>
                      {Object.entries(m.meta.all_candidates).map(([name, mm]) => (
                        <tr key={name} className={cn(name === m.meta.algorithm && 'text-brand-700')}>
                          <td className="px-4 py-1.5 tabular-nums">{name}</td>
                          <td className="px-4 py-1.5 tabular-nums">{mm.f1}</td>
                          <td className="px-4 py-1.5 tabular-nums">{mm.roc_auc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function Reports() {
  const [status, setStatus] = useState('pending')
  const [items, setItems] = useState<FraudReport[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reviewing, setReviewing] = useState<{ r: FraudReport; to: 'verified' | 'rejected' } | null>(null)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    setItems(null)
    api.get(`/api/admin/reports${status ? `?status=${status}` : ''}`).then((r) => setItems(r.data)).catch((e) => setError(errorMessage(e)))
  }, [status])
  useEffect(load, [load])

  const submit = async () => {
    if (!reviewing) return
    setBusy(true)
    try {
      await api.patch(`/api/admin/reports/${reviewing.r.id}`, { status: reviewing.to, admin_notes: notes || null })
      toast.success(`Report ${reviewing.to}`)
      setReviewing(null)
      setNotes('')
      load()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const openEvidence = async (r: FraudReport, f: string) => {
    try {
      const res = await fetch(`/api/admin/reports/${r.id}/evidence/${f}`, { headers: { Authorization: `Bearer ${tokenStore.get()}` } })
      if (!res.ok) throw new Error()
      window.open(URL.createObjectURL(await res.blob()), '_blank', 'noopener')
    } catch {
      toast.error('Could not open evidence file')
    }
  }
  return (
    <div>
      <div className="segmented mb-5">
        {['pending', 'verified', 'rejected', ''].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cn('tab', status === s && 'tab-active')}>{s ? s[0].toUpperCase() + s.slice(1) : 'All'}</button>
        ))}
      </div>
      {error ? <ErrorState message={error} onRetry={load} /> : !items ? <LoadingSkeleton variant="table" /> : items.length === 0 ? (
        <div className="card"><EmptyState icon={CheckCircle2} title="Nothing here" message="No reports in this state." /></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((r) => (
            <ReportItem key={r.id} r={r}>
              <p className="mt-2 text-xs text-fg3">Reported by {r.reporter?.full_name} ({r.reporter?.email})</p>
              {r.evidence_files && r.evidence_files.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {r.evidence_files.map((f, i) => (
                    <button key={f} onClick={() => openEvidence(r, f)} className="chip border-black/10 bg-fill text-fg hover:text-fg">
                      <Paperclip className="h-3 w-3" /> Evidence {i + 1}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-4 flex gap-2 border-t border-black/[0.06] pt-3">
                {r.status !== 'verified' && <Button size="sm" variant="danger" icon={ShieldAlert} onClick={() => setReviewing({ r, to: 'verified' })}>Verify as scam</Button>}
                {r.status !== 'rejected' && <Button size="sm" variant="ghost" icon={XCircle} onClick={() => setReviewing({ r, to: 'rejected' })}>Reject</Button>}
              </div>
            </ReportItem>
          ))}
        </div>
      )}
      <Modal open={!!reviewing} onClose={() => setReviewing(null)} title={reviewing?.to === 'verified' ? 'Verify report' : 'Reject report'}>
        <div className="space-y-4">
          <p className="text-sm text-fg2">
            {reviewing?.to === 'verified'
              ? 'Verified reports become public community warnings and increase the risk score of future scans mentioning this company or recruiter.'
              : 'Rejected reports are not shown publicly. The reporter is notified.'}
          </p>
          <Field label="Admin notes (shared with the reporter)"><textarea className="input min-h-[90px]" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReviewing(null)}>Cancel</Button>
            <Button variant={reviewing?.to === 'verified' ? 'danger' : 'primary'} loading={busy} onClick={submit}>Confirm</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function UsersTab() {
  const { user: me } = useAuth()
  const [items, setItems] = useState<User[] | null>(null)
  const [q, setQ] = useState('')
  const load = useCallback(() => {
    api.get(`/api/admin/users?q=${encodeURIComponent(q)}`).then((r) => setItems(r.data)).catch((e) => toast.error(errorMessage(e)))
  }, [q])
  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])
  const update = async (u: User, body: object) => {
    try {
      await api.patch(`/api/admin/users/${u.id}`, body)
      toast.success('User updated')
      load()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  return (
    <div className="card overflow-x-auto">
      <div className="border-b border-black/[0.06] p-4"><input className="input max-w-sm" placeholder="Search users…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!items ? <LoadingSkeleton variant="table" /> : (
        <table className="w-full min-w-[760px]">
          <thead className="border-b border-black/[0.06]"><tr><th className="table-head">User</th><th className="table-head">Role</th><th className="table-head">Scans</th><th className="table-head">Joined</th><th className="table-head">Last login</th><th className="table-head text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-black/[0.06]">
            {items.map((u) => (
              <tr key={u.id}>
                <td className="table-cell"><p className="font-medium text-fg">{u.full_name}</p><p className="text-xs text-fg3">{u.email}</p></td>
                <td className="table-cell"><span className={cn('chip', u.role === 'admin' ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-500' : 'border-black/10 bg-black/[0.04] text-fg')}>{u.role}</span></td>
                <td className="table-cell tabular-nums">{u.scan_count}</td>
                <td className="table-cell text-fg2">{fmtDate(u.created_at)}</td>
                <td className="table-cell text-fg2">{timeAgo(u.last_login)}</td>
                <td className="table-cell text-right">
                  {u.id !== me?.id && (
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" icon={UserCheck} onClick={() => update(u, { role: u.role === 'admin' ? 'user' : 'admin' })}>{u.role === 'admin' ? 'Make user' : 'Make admin'}</Button>
                      <Button size="sm" variant={u.is_active ? 'danger' : 'secondary'} onClick={() => update(u, { is_active: !u.is_active })}>{u.is_active ? 'Deactivate' : 'Activate'}</Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function Integrations() {
  const [items, setItems] = useState<Board[] | null>(null)
  const [edit, setEdit] = useState<Board | null>(null)
  const [form, setForm] = useState({ is_enabled: true, support_level: 'manual_import', status_note: '' })
  const load = useCallback(() => {
    api.get('/api/admin/boards').then((r) => setItems(r.data)).catch((e) => toast.error(errorMessage(e)))
  }, [])
  useEffect(load, [load])
  const save = async () => {
    if (!edit) return
    try {
      await api.patch(`/api/admin/boards/${edit.slug}`, form)
      toast.success('Integration updated')
      setEdit(null)
      load()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  if (!items) return <LoadingSkeleton variant="table" />
  return (
    <>
      <Banner>Support level controls what users see. Set it to “API available” only after partner credentials are configured on the server (see README).</Banner>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {items.map((b) => (
          <div key={b.slug} className="card p-5">
            <div className="flex items-start gap-3">
              <PlatformMark slug={b.slug} size={40} />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-fg">{b.name}</p>
                  <span className={cn('chip', b.is_enabled ? 'border-emerald-500/30 bg-emerald-500/10 text-green-700' : 'border-black/10 text-fg3')}>{b.is_enabled ? 'Enabled' : 'Disabled'}</span>
                </div>
                <p className="text-xs text-fg3">{b.support_level.replace('_', ' ')} · {b.connected_users} connected · {b.awaiting_authorization} awaiting authorisation</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-fg2">{b.status_note}</p>
            <div className="mt-3 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => { setEdit(b); setForm({ is_enabled: b.is_enabled, support_level: b.support_level, status_note: b.status_note }) }}>Manage</Button>
            </div>
          </div>
        ))}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Manage ${edit?.name}`}>
        <div className="space-y-4">
          <Toggle checked={form.is_enabled} onChange={(v) => setForm({ ...form, is_enabled: v })} label="Integration enabled for users" />
          <Field label="Support level">
            <select className="input" value={form.support_level} onChange={(e) => setForm({ ...form, support_level: e.target.value })}>
              <option value="api_available">API available (Supported)</option>
              <option value="integration_pending">Integration pending</option>
              <option value="manual_import">Manual import available</option>
            </select>
          </Field>
          <Field label="Status note shown to users"><textarea className="input min-h-[100px]" value={form.status_note} onChange={(e) => setForm({ ...form, status_note: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save}>Save</Button></div>
        </div>
      </Modal>
    </>
  )
}

function AuditLog() {
  const [items, setItems] = useState<{ id: number; action: string; user_email: string | null; entity_type: string | null; entity_id: string | null; ip_address: string | null; created_at: string }[] | null>(null)
  useEffect(() => {
    api.get('/api/admin/activity?limit=150').then((r) => setItems(r.data)).catch((e) => toast.error(errorMessage(e)))
  }, [])
  if (!items) return <LoadingSkeleton variant="table" />
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[700px]">
        <thead className="border-b border-black/[0.06]"><tr><th className="table-head">When</th><th className="table-head">Action</th><th className="table-head">User</th><th className="table-head">Entity</th><th className="table-head">IP</th></tr></thead>
        <tbody className="divide-y divide-black/[0.06]">
          {items.map((a) => (
            <tr key={a.id}>
              <td className="table-cell whitespace-nowrap text-fg2">{timeAgo(a.created_at)}</td>
              <td className="table-cell tabular-nums text-xs text-brand-700">{a.action}</td>
              <td className="table-cell text-fg">{a.user_email ?? '—'}</td>
              <td className="table-cell text-fg2">{a.entity_type ? `${a.entity_type} #${a.entity_id}` : '—'}</td>
              <td className="table-cell tabular-nums text-xs text-fg3">{a.ip_address ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
