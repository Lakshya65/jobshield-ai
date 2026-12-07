import { motion } from 'framer-motion'
import {
  AlertOctagon,
  BadgeCheck,
  Brain,
  Building2,
  CheckCircle2,
  CircleDashed,
  FileWarning,
  Flag,
  Globe,
  IndianRupee,
  Info,
  Lightbulb,
  Mail,
  ShieldAlert,
  Sparkles,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Evidence, Indicator, Report } from '../lib/types'
import { cn, RISK } from '../lib/utils'
import RiskScoreBadge from './RiskScoreBadge'
import { ComponentBars, RiskGauge } from './RiskScoreChart'
import { Banner } from './ui'

function Section({ title, icon: Icon, children, className, delay = 0 }: { title: string; icon: LucideIcon; children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className={cn('card p-5', className)}>
      <h3 className="mb-4 flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-fg">
        <Icon className="h-4 w-4 text-brand-700" /> {title}
      </h3>
      {children}
    </motion.section>
  )
}

const SEV = {
  high: 'border-transparent bg-[#ff3b30]/[0.06] text-[#d70015]',
  medium: 'border-transparent bg-[#ff9500]/[0.08] text-[#c93400]',
  low: 'border-transparent bg-[#ffb800]/[0.1] text-[#9a5b00]',
  info: 'border-transparent bg-canvas text-fg',
}

function IndicatorRow({ ind }: { ind: Indicator }) {
  return (
    <div className={cn('rounded-xl border p-3.5', SEV[ind.severity])}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold">{ind.label}</p>
        <span className="shrink-0 tabular-nums text-xs opacity-80">+{Math.round(ind.points)}</span>
      </div>
      <p className="mt-1 text-xs text-fg2">{ind.explanation}</p>
      {ind.matches.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ind.matches.map((m) => (
            <span key={m} className="rounded-md bg-white/80 px-2 py-0.5 tabular-nums text-[11px] text-fg">
              {m}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

const EV_ICON = {
  pass: <CheckCircle2 className="h-4 w-4 text-green-700" />,
  warn: <AlertOctagon className="h-4 w-4 text-amber-700" />,
  fail: <XCircle className="h-4 w-4 text-red-600" />,
  unknown: <CircleDashed className="h-4 w-4 text-fg3" />,
  missing: <CircleDashed className="h-4 w-4 text-fg3" />,
}

export function EvidenceList({ items }: { items: Evidence[] }) {
  if (!items.length) return <p className="text-sm text-fg3">No checks could be run with the information provided.</p>
  return (
    <ul className="space-y-2.5">
      {items.map((e, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <span className="mt-0.5">{EV_ICON[e.status]}</span>
          <div className="min-w-0">
            <p className="text-fg">
              {e.check} <span className="ml-1 text-[12px] text-fg3">{e.source}</span>
            </p>
            <p className="break-words text-xs text-fg2">{e.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function AnalysisReport({ report, title, actions }: { report: Report; title?: string; actions?: ReactNode }) {
  const r = RISK[report.risk_level]
  const companyInds = report.indicators.filter((i) => ['company', 'recruiter', 'community'].includes(i.category))
  const contentInds = report.indicators.filter((i) => !['company', 'recruiter', 'community'].includes(i.category))
  return (
    <div className="space-y-5">
      {report.analysis_mode !== 'full' && (
        <Banner tone={report.analysis_mode === 'rules_only' ? 'warn' : 'info'} icon={Info}>
          <strong className="font-semibold">{report.analysis_mode === 'rules_only' ? 'Preliminary analysis' : 'Demo model'}:</strong> {report.analysis_mode_note}
        </Banner>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Score */}
        <motion.section initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className={cn('card relative overflow-hidden p-6', r.ring)}>
          <div className="absolute inset-x-0 top-0 h-1" style={{ background: r.color }} />
          <p className="text-center text-[13px] font-medium text-fg3">Fraud Risk Score</p>
          <div className="mt-4">
            <RiskGauge score={report.risk_score} level={report.risk_level} />
          </div>
          <div className="mt-4 flex flex-col items-center gap-2 text-center">
            <RiskScoreBadge level={report.risk_level} />
            <p className={cn('text-sm font-semibold', r.text)}>{report.classification}</p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-4 text-center">
            <div>
              <p className="text-[12px] text-fg3">ML fraud prob.</p>
              <p className="tabular-nums text-lg font-bold text-fg">{report.ml.available ? `${Math.round((report.ml.fraud_probability ?? 0) * 100)}%` : 'N/A'}</p>
            </div>
            <div>
              <p className="text-[12px] text-fg3">ML confidence</p>
              <p className="tabular-nums text-lg font-bold text-fg">{report.ml.available ? `${Math.round((report.ml.confidence ?? 0) * 100)}%` : 'N/A'}</p>
            </div>
          </div>
          {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
        </motion.section>

        <div className="space-y-5 lg:col-span-2">
          {title && <h2 className="text-xl font-bold">{title}</h2>}
          <Section title="AI explanation" icon={Sparkles}>
            <p className="text-[15px] leading-relaxed text-fg">{report.explanation}</p>
            <p className="mt-3 text-xs text-fg3">{report.disclaimer}</p>
          </Section>
          <Section title="Score breakdown" icon={Brain} delay={0.05}>
            <ComponentBars components={report.components} />
            <p className="mt-3 text-xs text-fg3">
              Thresholds: Low &lt; {report.thresholds.moderate} · Moderate {report.thresholds.moderate}–{report.thresholds.high - 1} · High {report.thresholds.high}–
              {report.thresholds.very_high - 1} · Very High ≥ {report.thresholds.very_high}
            </p>
          </Section>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Fraud indicators" icon={ShieldAlert} delay={0.1}>
          {contentInds.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-green-700">
              <BadgeCheck className="h-4 w-4" /> No content-based scam indicators detected.
            </div>
          ) : (
            <div className="space-y-2.5">
              {contentInds.map((i) => (
                <IndicatorRow key={i.id} ind={i} />
              ))}
            </div>
          )}
        </Section>

        <div className="space-y-5">
          <Section title="Payment request detection" icon={IndianRupee} delay={0.12}>
            {report.payment_request.detected ? (
              <Banner tone="danger" icon={AlertOctagon}>
                Payment request detected: {report.payment_request.matches.map((m) => `“${m}”`).join(', ')}. Genuine employers never charge candidates.
              </Banner>
            ) : (
              <p className="flex items-center gap-2 text-sm text-green-700">
                <CheckCircle2 className="h-4 w-4" /> No request for fees or deposits found.
              </p>
            )}
            <div className="mt-4">
              <p className="label">Salary / stipend analysis</p>
              <p className="text-sm text-fg">{report.salary_analysis.assessment}</p>
              {report.salary_analysis.claims.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {report.salary_analysis.claims.map((c) => (
                    <span key={c.text} className="chip border-black/10 bg-fill text-fg">
                      {c.text} ≈ ₹{c.monthly_inr_estimate.toLocaleString('en-IN')}/mo
                    </span>
                  ))}
                </div>
              )}
            </div>
          </Section>
          <Section title="Suspicious keywords" icon={Flag} delay={0.14}>
            {report.suspicious_keywords.length ? (
              <div className="flex flex-wrap gap-1.5">
                {report.suspicious_keywords.map((k) => (
                  <span key={k} className="chip border-red-500/25 bg-red-500/[0.07] text-red-600">
                    {k}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-fg2">None found.</p>
            )}
          </Section>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Company & website checks" icon={Building2} delay={0.16}>
          <EvidenceList items={report.company_verification.evidence ?? []} />
          {companyInds.filter((i) => i.category === 'company' || i.category === 'community').length > 0 && (
            <div className="mt-4 space-y-2">
              {companyInds
                .filter((i) => i.category === 'company' || i.category === 'community')
                .map((i) => (
                  <IndicatorRow key={i.id} ind={i} />
                ))}
            </div>
          )}
        </Section>
        <Section title="Recruiter & email authenticity" icon={Mail} delay={0.18}>
          <EvidenceList items={report.recruiter_verification.evidence} />
          {(report.recruiter_verification.contacts.emails.length > 0 || report.recruiter_verification.contacts.phones.length > 0) && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {[...report.recruiter_verification.contacts.emails, ...report.recruiter_verification.contacts.phones].map((c) => (
                <span key={c} className="chip border-black/10 bg-fill tabular-nums text-fg">
                  {c}
                </span>
              ))}
            </div>
          )}
          {companyInds.filter((i) => i.category === 'recruiter').length > 0 && (
            <div className="mt-4 space-y-2">
              {companyInds
                .filter((i) => i.category === 'recruiter')
                .map((i) => (
                  <IndicatorRow key={i.id} ind={i} />
                ))}
            </div>
          )}
        </Section>
      </div>

      {report.document && (
        <Section title={`Document analysis · ${report.document.filename}`} icon={FileWarning}>
          {report.document.clauses.length === 0 ? (
            <p className="text-sm text-green-700">No suspicious clauses (fees, deposits, OTP or bank-detail requests) found.</p>
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {report.document.clauses.map((c) => (
                <div key={c.id} className="rounded-xl border border-orange-500/25 bg-orange-500/[0.05] p-3">
                  <p className="text-sm font-semibold text-orange-600">{c.label}</p>
                  <p className="mt-1 text-xs italic text-fg2">“…{c.excerpt}…”</p>
                </div>
              ))}
            </div>
          )}
          {report.document.document_notes.length > 0 && (
            <ul className="mt-3 list-inside list-disc text-xs text-fg3">
              {report.document.document_notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="ML model insight" icon={Brain}>
          {report.ml.available ? (
            <>
              <p className="mb-3 text-xs text-fg3">
                {report.ml.algorithm} · {report.ml.model_version} {report.ml.is_demo && '· trained on synthetic demo data'}
              </p>
              <p className="label">Phrases that most influenced the prediction <span className="normal-case tracking-normal text-fg3">(change in fraud probability, percentage points)</span></p>
              <div className="space-y-1.5">
                {report.ml.top_terms.slice(0, 8).map((t) => (
                  <div key={t.term} className="flex items-center gap-3 text-sm">
                    <span className="w-36 truncate tabular-nums text-xs text-fg">{t.term}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fill">
                      <div
                        className={cn('h-full rounded-full', t.direction === 'fraud' ? 'bg-red-400' : 'bg-emerald-400')}
                        style={{ width: `${(Math.abs(t.impact) / Math.max(...report.ml.top_terms.map((x) => Math.abs(x.impact)), 1e-6)) * 100}%` }}
                      />
                    </div>
                    <span className={cn('w-14 text-right tabular-nums text-xs', t.direction === 'fraud' ? 'text-red-600' : 'text-green-700')}>
                      {t.impact > 0 ? '+' : ''}
                      {(t.impact * 100).toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-fg2">{report.ml.note || 'ML model unavailable; rule-based analysis only.'}</p>
          )}
        </Section>
        <Section title="Missing information" icon={Globe}>
          {report.missing_information.length ? (
            <>
              <ul className="space-y-1.5">
                {report.missing_information.map((m) => (
                  <li key={m} className="flex items-center gap-2 text-sm text-fg">
                    <CircleDashed className="h-3.5 w-3.5 text-fg3" /> {m}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-fg3">Missing details alone are not evidence of fraud. They make a listing harder to verify.</p>
            </>
          ) : (
            <p className="text-sm text-green-700">The listing includes the key details we look for.</p>
          )}
        </Section>
      </div>

      <Section title="Recommended safety actions" icon={Lightbulb}>
        <ol className="space-y-2.5">
          {report.recommendations.map((rec, i) => (
            <li key={i} className="flex gap-3 text-sm text-fg">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-500/15 tabular-nums text-xs text-brand-700">{i + 1}</span>
              {rec}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  )
}
