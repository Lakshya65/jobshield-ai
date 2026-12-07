import { AlertTriangle, CheckCircle2, Clock, Flag, Paperclip, ShieldAlert, Users, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { Banner, Button, EmptyState, ErrorState, Field, Modal, PageHeader } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { FraudReport, Scan } from '../lib/types'
import { cn, fmtDate } from '../lib/utils'

export const CATEGORY_LABEL: Record<string, string> = {
  payment_request: 'Asked for payment',
  fake_offer_letter: 'Fake offer letter',
  impersonation: 'Impersonating a company',
  task_scam: 'Task / easy-money scam',
  data_theft: 'Collected personal data',
  no_response_after_payment: 'Disappeared after payment',
  other: 'Other',
}

export const STATUS_CHIP = {
  pending: { cls: 'border-amber-400/30 bg-amber-400/10 text-amber-700', icon: Clock, label: 'Pending review (unverified)' },
  verified: { cls: 'border-red-500/30 bg-red-500/10 text-red-600', icon: ShieldAlert, label: 'Verified by admin' },
  rejected: { cls: 'border-slate-400/25 bg-slate-400/10 text-fg2', icon: XCircle, label: 'Rejected' },
}

export function ReportModal({ open, onClose, scan, onDone }: { open: boolean; onClose: () => void; scan?: Scan | null; onDone?: () => void }) {
  const init = () => ({
    report_type: 'job',
    category: scan?.report.payment_request.detected ? 'payment_request' : 'other',
    company_name: scan?.company_name ?? '',
    recruiter_contact: scan?.report.recruiter_verification.contacts.emails[0] ?? '',
    job_title: scan?.title ?? '',
    listing_url: '',
    description: '',
  })
  const [f, setF] = useState(init)
  const [files, setFiles] = useState<File[]>([])
  const [loading, setLoading] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) { setF(init()); setFiles([]) } }, [open])
  const set = (k: keyof ReturnType<typeof init>) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (f.description.trim().length < 20) return toast.error('Please describe what happened (20+ characters)')
    setLoading(true)
    const fd = new FormData()
    Object.entries(f).forEach(([k, v]) => v && fd.append(k, v))
    if (scan) fd.append('job_scan_id', String(scan.id))
    files.forEach((x) => fd.append('evidence', x))
    try {
      await api.post('/api/reports', fd)
      toast.success('Report submitted for admin review')
      onClose()
      onDone?.()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Report a suspicious job or recruiter" width="max-w-2xl">
      <form onSubmit={submit} className="space-y-4">
        <div className="segmented flex w-full">
          {(['job', 'recruiter'] as const).map((t) => (
            <button type="button" key={t} onClick={() => setF((s) => ({ ...s, report_type: t }))} className={cn('tab flex-1', f.report_type === t && 'tab-active')}>
              Report {t}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <select className="input" value={f.category} onChange={set('category')}>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Company name"><input className="input" value={f.company_name} onChange={set('company_name')} /></Field>
          {f.report_type === 'job' ? (
            <>
              <Field label="Job title"><input className="input" value={f.job_title} onChange={set('job_title')} /></Field>
              <Field label="Listing URL"><input className="input" type="url" value={f.listing_url} onChange={set('listing_url')} /></Field>
            </>
          ) : (
            <div className="sm:col-span-2">
              <Field label="Recruiter email or phone *"><input className="input" required value={f.recruiter_contact} onChange={set('recruiter_contact')} /></Field>
            </div>
          )}
        </div>
        <Field label="What happened? *" hint="Stick to facts. Don't include your own passwords or full bank details.">
          <textarea className="input min-h-[110px]" value={f.description} onChange={set('description')} />
        </Field>
        <div>
          <span className="label">Evidence (screenshots / PDFs, up to 5)</span>
          <button type="button" onClick={() => ref.current?.click()} className="flex w-full items-center gap-2 rounded-xl border border-dashed border-black/[0.14] px-4 py-3 text-sm text-fg2 hover:border-brand-600/40">
            <Paperclip className="h-4 w-4" /> {files.length ? files.map((x) => x.name).join(', ') : 'Attach files'}
          </button>
          <input ref={ref} type="file" multiple accept=".pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))} />
        </div>
        <Banner tone="info">Reports are reviewed by an administrator. Unverified reports are never shown to others as confirmed fraud.</Banner>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={loading} icon={Flag}>Submit report</Button>
        </div>
      </form>
    </Modal>
  )
}

export function ReportItem({ r, children }: { r: FraudReport; children?: ReactNode }) {
  const s = STATUS_CHIP[r.status]
  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-fg">{r.company_name || r.recruiter_contact || r.job_title || 'Unnamed report'}</p>
          <p className="text-xs text-fg3">
            {r.report_type === 'job' ? 'Job' : 'Recruiter'} · {CATEGORY_LABEL[r.category] ?? r.category} · {fmtDate(r.created_at)}
            {r.recruiter_contact && r.company_name ? ` · ${r.recruiter_contact}` : ''}
          </p>
        </div>
        <span className={cn('chip', s.cls)}><s.icon className="h-3 w-3" /> {s.label}</span>
      </div>
      <p className="mt-3 text-sm text-fg">{r.description}</p>
      {r.admin_notes && <p className="mt-2 rounded-lg bg-canvas px-3 py-2 text-xs text-fg2">Admin note: {r.admin_notes}</p>}
      {r.evidence_count > 0 && <p className="mt-2 flex items-center gap-1 text-xs text-fg3"><Paperclip className="h-3 w-3" /> {r.evidence_count} evidence file(s)</p>}
      {children}
    </div>
  )
}

export default function Community() {
  const [tab, setTab] = useState<'warnings' | 'mine'>('warnings')
  const [community, setCommunity] = useState<{ verified: FraudReport[]; pending_count: number } | null>(null)
  const [mine, setMine] = useState<FraudReport[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const load = useCallback(() => {
    setError(null)
    Promise.all([api.get('/api/reports/community'), api.get('/api/reports/mine')])
      .then(([c, m]) => {
        setCommunity(c.data)
        setMine(m.data)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])

  return (
    <>
      <PageHeader icon={Users} title="Community Reporting" subtitle="Warn other students about scams. Every report is reviewed by an administrator before it becomes a community warning." actions={<Button icon={Flag} onClick={() => setOpen(true)}>Report job or recruiter</Button>} />
      <div className="segmented mb-6">
        <button className={cn('tab', tab === 'warnings' && 'tab-active')} onClick={() => setTab('warnings')}>Verified warnings</button>
        <button className={cn('tab', tab === 'mine' && 'tab-active')} onClick={() => setTab('mine')}>My report history {mine && <span className="ml-1 tabular-nums text-xs text-fg3">{mine.length}</span>}</button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !community || !mine ? (
        <LoadingSkeleton variant="table" />
      ) : tab === 'warnings' ? (
        <div className="space-y-4">
          <Banner tone="warn" icon={AlertTriangle}>
            {community.pending_count} report(s) are awaiting review. Pending reports are unverified and are not shown here.
          </Banner>
          {community.verified.length === 0 ? (
            <div className="card"><EmptyState icon={CheckCircle2} title="No verified warnings yet" message="Admin-verified scam reports will appear here." /></div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">{community.verified.map((r) => <ReportItem key={r.id} r={r} />)}</div>
          )}
        </div>
      ) : mine.length === 0 ? (
        <div className="card"><EmptyState icon={Flag} title="You haven't reported anything" message="If a recruiter asked you for money or personal data, report it to protect others." action={<Button icon={Flag} onClick={() => setOpen(true)}>Make a report</Button>} /></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">{mine.map((r) => <ReportItem key={r.id} r={r} />)}</div>
      )}
      <ReportModal open={open} onClose={() => setOpen(false)} onDone={load} />
    </>
  )
}
