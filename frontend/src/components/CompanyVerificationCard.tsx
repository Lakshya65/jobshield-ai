import { motion } from 'framer-motion'
import { Building2, Globe, Lock, LockOpen, ShieldCheck, Users } from 'lucide-react'
import type { Company } from '../lib/types'
import { cn, timeAgo } from '../lib/utils'
import { EvidenceList } from './AnalysisReport'

function trustTone(t: number | null) {
  if (t === null) return { text: 'text-fg2', label: 'Insufficient data', bar: '#3A4F86' }
  if (t >= 75) return { text: 'text-green-700', label: 'No major red flags', bar: '#22C55E' }
  if (t >= 45) return { text: 'text-amber-700', label: 'Verify carefully', bar: '#F5B83D' }
  return { text: 'text-red-600', label: 'Multiple warning signs', bar: '#EF4444' }
}

export default function CompanyVerificationCard({ company }: { company: Company }) {
  const tone = trustTone(company.trust_score)
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card p-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-500/10 ring-1 ring-brand-600/20">
            <Building2 className="h-6 w-6 text-brand-700" />
          </div>
          <div>
            <h2 className="text-xl font-bold">{company.name}</h2>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg2">
              <span className="flex items-center gap-1">
                <Globe className="h-3.5 w-3.5" /> {company.domain ?? 'No website'}
              </span>
              <span className="flex items-center gap-1">
                {company.https_ok ? <Lock className="h-3.5 w-3.5 text-green-700" /> : <LockOpen className="h-3.5 w-3.5" />}
                {company.https_ok === null ? 'HTTPS unknown' : company.https_ok ? 'HTTPS ok' : 'No HTTPS'}
              </span>
              <span>Domain age: {company.domain_age_days !== null ? `${company.domain_age_days} days` : 'unavailable'}</span>
            </div>
            <p className="mt-1 text-xs text-fg3">Checked {timeAgo(company.last_checked_at)}</p>
          </div>
        </div>
        <div className="min-w-[200px] rounded-xl bg-canvas p-4">
          <p className="text-[12px] text-fg3">Verification score</p>
          <p className={cn('tabular-nums text-3xl font-bold', tone.text)}>{company.trust_score ?? '—'}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill">
            <div className="h-full rounded-full" style={{ width: `${company.trust_score ?? 0}%`, background: tone.bar }} />
          </div>
          <p className={cn('mt-1.5 text-xs', tone.text)}>{tone.label}</p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <p className="label flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Evidence & sources
          </p>
          <EvidenceList items={company.evidence} />
          {company.indicators && company.indicators.length > 0 && (
            <div className="mt-4 space-y-2">
              {company.indicators.map((i) => (
                <div key={i.id} className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-3">
                  <p className="text-sm font-semibold text-amber-700">{i.label}</p>
                  <p className="mt-0.5 text-xs text-fg2">{i.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div className="rounded-xl bg-canvas p-4">
            <p className="label">On JobShield</p>
            <p className="text-sm text-fg">
              Scanned <strong className="text-fg">{company.platform_stats?.times_scanned ?? 0}</strong> time(s) · average risk{' '}
              <strong className="text-fg">{company.platform_stats?.average_risk ?? '—'}</strong>
            </p>
          </div>
          <div className="rounded-xl bg-canvas p-4">
            <p className="label flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> Community reports
            </p>
            <p className="text-sm text-fg">
              <strong className="text-fg">{company.verified_report_count}</strong> admin-verified ·{' '}
              <span className="text-fg2">{company.community?.pending_unverified_count ?? 0} pending (unverified)</span>
            </p>
            {company.community?.verified_reports.map((r) => (
              <p key={r.id} className="mt-2 border-l-2 border-red-500/40 pl-3 text-xs text-fg2">
                {r.description}
              </p>
            ))}
            <p className="mt-2 text-[11px] text-fg3">{company.community?.note}</p>
          </div>
          <p className="text-xs text-fg3">
            Verification signals are heuristics from public information. A new domain or missing details alone never mark a company as fraudulent.
          </p>
        </div>
      </div>
    </motion.div>
  )
}
