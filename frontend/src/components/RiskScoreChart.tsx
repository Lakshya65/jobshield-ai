import { motion } from 'framer-motion'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { RiskLevel } from '../lib/types'
import { RISK } from '../lib/utils'

/** Semi-circular animated gauge for a single 0–100 risk score. */
export function RiskGauge({ score, level, size = 220 }: { score: number; level: RiskLevel; size?: number }) {
  const r = 80
  const circ = Math.PI * r
  const color = RISK[level].color
  return (
    <div className="relative mx-auto" style={{ width: size, height: size * 0.62 }}>
      <svg viewBox="0 0 200 120" className="h-full w-full">
        <defs>
          <linearGradient id="gaugeTrack" x1="0" x2="1">
            <stop offset="0%" stopColor="#e8e8ed" />
            <stop offset="100%" stopColor="#e8e8ed" />
          </linearGradient>
        </defs>
        <path d="M20 105 A80 80 0 0 1 180 105" fill="none" stroke="url(#gaugeTrack)" strokeWidth="12" strokeLinecap="round" />
        <motion.path
          d="M20 105 A80 80 0 0 1 180 105"
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: circ * (1 - score / 100) }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
          
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }} className="font-display text-[56px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-fg">
          {score}
        </motion.div>
        <div className="mt-1 text-[13px] text-fg3">out of 100</div>
      </div>
    </div>
  )
}

const tooltipStyle = { background: 'rgba(255,255,255,.96)', border: 'none', borderRadius: 12, fontSize: 12, color: '#1d1d1f', boxShadow: '0 8px 30px rgba(0,0,0,.12)' }

export function RiskDistributionChart({ data }: { data: { level: RiskLevel; label: string; count: number }[] }) {
  const total = data.reduce((a, b) => a + b.count, 0)
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row xl:flex-col min-[1400px]:flex-row">
      <div className="relative h-48 w-48 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={total ? data : [{ label: 'None', count: 1, level: 'low' }]} dataKey="count" nameKey="label" innerRadius={62} outerRadius={84} animationDuration={700} paddingAngle={total ? 3 : 0} stroke="none">
              {(total ? data : [{ level: 'none' }]).map((d, i) => (
                <Cell key={i} fill={total ? RISK[d.level as RiskLevel].color : '#e8e8ed'} />
              ))}
            </Pie>
            {total > 0 && <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#1d1d1f' }} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="tabular-nums text-2xl font-bold text-fg">{total}</div>
            <div className="text-[12px] text-fg3">scans</div>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-2.5">
        {data.map((d) => (
          <li key={d.level} className="flex items-center justify-between gap-4 whitespace-nowrap text-sm">
            <span className="flex items-center gap-2 text-fg">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: RISK[d.level].color }} />
              {RISK[d.level].label}
            </span>
            <span className="tabular-nums text-fg2">
              {d.count} <span className="text-fg3">· {total ? Math.round((d.count / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function TrendChart({ data }: { data: { date: string; safe: number; suspicious: number; high: number }[] }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <BarChart data={data.map((d) => ({ ...d, day: new Date(d.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }))} barSize={12}>
          <CartesianGrid stroke="rgba(0,0,0,.06)" vertical={false} />
          <XAxis dataKey="day" tick={{ fill: '#86868b', fontSize: 11 }} axisLine={false} tickLine={false} interval={1} />
          <YAxis allowDecimals={false} tick={{ fill: '#86868b', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(0,0,0,.04)' }} />
          <Bar dataKey="safe" name="Safe" stackId="a" fill={RISK.low.color} />
          <Bar dataKey="suspicious" name="Suspicious" stackId="a" fill={RISK.moderate.color} />
          <Bar dataKey="high" name="High risk" stackId="a" fill={RISK.very_high.color} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ComponentBars({ components }: { components: { name: string; score: number; weight: number }[] }) {
  return (
    <div className="space-y-3">
      {components.map((c, i) => (
        <div key={c.name}>
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-fg">{c.name}</span>
            <span className="tabular-nums text-fg2">
              {c.score}/100 <span className="text-fg3">× {Math.round(c.weight * 100)}%</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-fill">
            <motion.div
              className="h-full rounded-full"
              style={{ background: c.score >= 60 ? RISK.very_high.color : c.score >= 30 ? RISK.moderate.color : RISK.low.color }}
              initial={{ width: 0 }}
              animate={{ width: `${c.score}%` }}
              transition={{ duration: 0.8, delay: 0.1 * i }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export { tooltipStyle }
