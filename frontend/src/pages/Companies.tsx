import { Building2, Search, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import CompanyVerificationCard from '../components/CompanyVerificationCard'
import { Skeleton } from '../components/LoadingSkeleton'
import { Banner, Button, EmptyState, Field, PageHeader } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { Company } from '../lib/types'
import { timeAgo } from '../lib/utils'

export default function Companies() {
  const [name, setName] = useState('')
  const [website, setWebsite] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Company | null>(null)
  const [recent, setRecent] = useState<Company[]>([])
  const [q, setQ] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      api.get(`/api/companies?q=${encodeURIComponent(q)}`).then((r) => setRecent(r.data)).catch(() => {})
    }, 250)
    return () => clearTimeout(t)
  }, [q, result])

  const verify = async (e: FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return toast.error('Enter a company name')
    setLoading(true)
    setResult(null)
    try {
      const { data } = await api.post('/api/companies/verify', { name: name.trim(), website: website.trim() || null })
      setResult(data)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const open = async (c: Company) => {
    try {
      const { data } = await api.get(`/api/companies/${c.id}`)
      setResult(data)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <>
      <PageHeader icon={Building2} title="Company Verification" subtitle="Check a company's website, domain and public signals before you share documents or accept an offer." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <form onSubmit={verify} className="card grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Company name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Infosys" /></Field>
            <Field label="Website (optional)"><input className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="company.com" /></Field>
            <Button type="submit" icon={ShieldCheck} loading={loading} className="h-[42px]">Verify</Button>
          </form>
          {loading && <Skeleton className="h-80 rounded-2xl" />}
          {result && <CompanyVerificationCard company={result} />}
          {!result && !loading && (
            <Banner icon={ShieldCheck}>
              Checks include brand-impersonation (known employers on non-official domains), name/domain consistency, suspicious domain patterns, HTTPS reachability and
              domain age via WHOIS where available. Each result shows its source.
            </Banner>
          )}
        </div>
        <aside className="card p-4">
          <p className="label">Previously checked</p>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg3" />
            <input className="input pl-9" placeholder="Search companies…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {recent.length === 0 ? (
            <EmptyState icon={Building2} title="Nothing yet" message="Companies you verify or scan appear here." />
          ) : (
            <ul className="space-y-1">
              {recent.map((c) => (
                <li key={c.id}>
                  <button onClick={() => open(c)} className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left hover:bg-black/[0.03]">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-fg">{c.name}</p>
                      <p className="truncate text-xs text-fg3">{c.domain ?? 'no domain'} · {timeAgo(c.last_checked_at)}</p>
                    </div>
                    {c.verified_report_count > 0 && <span className="chip border-red-500/30 bg-red-500/10 text-red-600">{c.verified_report_count} reports</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  )
}
