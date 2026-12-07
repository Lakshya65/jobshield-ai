import { AlertTriangle, ArrowRight, Gauge, LayoutDashboard, Plug, ScanSearch, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { NotificationItem } from '../components/NotificationPanel'
import RiskScoreBadge from '../components/RiskScoreBadge'
import { RiskDistributionChart, TrendChart } from '../components/RiskScoreChart'
import { Banner, Button, EmptyState, ErrorState, PageHeader, StatCard } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api, errorMessage } from '../lib/api'
import type { Notification, RiskLevel, ScanSummary } from '../lib/types'
import { SOURCE_LABEL, timeAgo } from '../lib/utils'

interface DashboardData {
  totals: { scanned: number; safe: number; suspicious: number; high_risk: number; connected_boards: number; average_risk: number | null }
  risk_distribution: { level: RiskLevel; label: string; count: number }[]
  trend: { date: string; safe: number; suspicious: number; high: number }[]
  sources: { source: string; count: number }[]
  recent_scans: ScanSummary[]
  recent_alerts: Notification[]
  model: { available: boolean; is_demo: boolean | null; version: string | null; algorithm: string | null }
}

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    api.get('/api/dashboard').then((r) => setData(r.data)).catch((e) => setError(errorMessage(e)))
  }, [])
  useEffect(load, [load])

  return (
    <>
      <PageHeader
        icon={LayoutDashboard}
        title={`Hi, ${user?.full_name.split(' ')[0] ?? 'there'}`}
        subtitle="Your fraud-detection overview across scans and connected job boards."
        actions={
          <Button size="lg" icon={ScanSearch} onClick={() => navigate('/scan')}>
            Scan New Job
          </Button>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !data ? (
        <LoadingSkeleton variant="page" />
      ) : (
        <div className="space-y-6">
          {data.model.available && data.model.is_demo && (
            <Banner tone="info" icon={AlertTriangle}>
              The ML component currently uses a model trained on a <strong>synthetic demo dataset</strong>. Rule-based and verification signals are fully active. An admin can retrain on a real dataset (see README).
            </Banner>
          )}
          {!data.model.available && <Banner tone="warn">No ML model is loaded. Scans run in preliminary rule-based mode.</Banner>}

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Total scanned" value={data.totals.scanned} icon={Gauge} hint={data.totals.average_risk !== null ? `Avg. risk ${data.totals.average_risk}` : undefined} />
            <StatCard label="Safe" value={data.totals.safe} icon={ShieldCheck} tone="green" delay={0.05} />
            <StatCard label="Suspicious" value={data.totals.suspicious} icon={ShieldQuestion} tone="amber" delay={0.1} />
            <StatCard label="High risk" value={data.totals.high_risk} icon={ShieldAlert} tone="red" delay={0.15} />
            <StatCard label="Connected boards" value={data.totals.connected_boards} icon={Plug} tone="cyan" delay={0.2} />
          </div>

          <div className="grid gap-6 xl:grid-cols-5">
            <section className="card p-5 xl:col-span-2">
              <h3 className="mb-5 text-[17px] font-semibold tracking-[-0.02em] text-fg">Risk distribution</h3>
              <RiskDistributionChart data={data.risk_distribution} />
            </section>
            <section className="card p-5 xl:col-span-3">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-fg">Fraud detection – last 14 days</h3>
                <div className="flex gap-3 text-[11px] text-fg3">
                  <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-risk-low" />Safe</span>
                  <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-risk-moderate" />Suspicious</span>
                  <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-risk-very_high" />High</span>
                </div>
              </div>
              <TrendChart data={data.trend} />
            </section>
          </div>

          <div className="grid gap-6 xl:grid-cols-5">
            <section className="card xl:col-span-3">
              <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-fg">Recent scans</h3>
                <Link to="/history" className="flex items-center gap-1 text-xs text-brand-700 hover:text-brand-700">
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {data.recent_scans.length === 0 ? (
                <EmptyState icon={ScanSearch} title="No scans yet" message="Paste a job description, upload an offer letter or import your job boards to get started." action={<Button onClick={() => navigate('/scan')} icon={ScanSearch}>Scan your first job</Button>} />
              ) : (
                <ul className="divide-y divide-black/[0.06]">
                  {data.recent_scans.map((s) => (
                    <li key={s.id}>
                      <Link to={`/reports/${s.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-black/[0.03]">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-fg">{s.title}</p>
                          <p className="truncate text-xs text-fg3">
                            {s.company_name ?? 'Unknown company'} · {SOURCE_LABEL[s.source_type] ?? s.source_type} · {timeAgo(s.created_at)}
                          </p>
                        </div>
                        <RiskScoreBadge level={s.risk_level} score={s.risk_score} size="sm" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card xl:col-span-2">
              <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-fg">Recent alerts</h3>
                <Link to="/notifications" className="text-xs text-brand-700 hover:text-brand-700">All</Link>
              </div>
              <div className="p-2">
                {data.recent_alerts.length === 0 ? (
                  <EmptyState icon={ShieldCheck} title="No alerts" message="You'll be alerted when a listing crosses your risk threshold." />
                ) : (
                  data.recent_alerts.map((n) => <NotificationItem key={n.id} n={n} onRead={() => n.link && navigate(n.link)} />)
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </>
  )
}
