import { ShieldAlert, ShieldCheck, ShieldQuestion, ShieldX } from 'lucide-react'
import type { RiskLevel } from '../lib/types'
import { cn, RISK } from '../lib/utils'

const ICONS = { low: ShieldCheck, moderate: ShieldQuestion, high: ShieldAlert, very_high: ShieldX }

export default function RiskScoreBadge({ level, score, size = 'md', showLabel = true }: { level: RiskLevel | null; score?: number | null; size?: 'sm' | 'md'; showLabel?: boolean }) {
  if (!level)
    return <span className="chip border-black/10 bg-black/[0.04] text-fg2">Not scanned</span>
  const r = RISK[level]
  const Icon = ICONS[level]
  return (
    <span className={cn('chip whitespace-nowrap', r.bg, r.ring, r.text, size === 'md' && 'px-3 py-1 text-[13px]')}>
      <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {score !== undefined && score !== null && <span className="tabular-nums font-bold">{score}</span>}
      {showLabel && <span>{r.label}</span>}
    </span>
  )
}
