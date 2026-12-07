import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../lib/utils'

const ACCENT: Record<string, string> = {
  'from-brand-500/20': 'text-brand-600',
  'from-cyan-400/20': 'text-[#5856d6]',
  'from-red-500/25': 'text-[#d70015]',
  'from-amber-400/20': 'text-[#c93400]',
}

export default function AdminStatsCard({ label, value, icon: Icon, sub, accent = 'from-brand-500/20', delay = 0 }: { label: string; value: number | string; icon: LucideIcon; sub?: string; accent?: string; delay?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.6, ease: [0.28, 0.11, 0.32, 1] }} className="card card-hover p-5">
      <Icon className={cn('h-6 w-6', ACCENT[accent] ?? 'text-brand-600')} strokeWidth={1.8} />
      <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-fg">{value}</p>
      <p className="mt-1.5 text-[13px] font-medium text-fg2">{label}</p>
      {sub && <p className="mt-0.5 text-xs text-fg3">{sub}</p>}
    </motion.div>
  )
}
