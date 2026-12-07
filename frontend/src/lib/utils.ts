import clsx, { type ClassValue } from 'clsx'
import type { RiskLevel } from './types'

export const cn = (...c: ClassValue[]) => clsx(c)

export const RISK: Record<RiskLevel, { label: string; short: string; color: string; text: string; bg: string; ring: string }> = {
  low: { label: 'Low Risk', short: 'Safe', color: '#34C759', text: 'text-[#248a3d]', bg: 'bg-[#34c759]/10', ring: 'border-[#34c759]/25' },
  moderate: { label: 'Moderate Risk', short: 'Suspicious', color: '#FFB800', text: 'text-[#b25000]', bg: 'bg-[#ffb800]/12', ring: 'border-[#ffb800]/30' },
  high: { label: 'High Risk', short: 'High Risk', color: '#FF9500', text: 'text-[#c93400]', bg: 'bg-[#ff9500]/10', ring: 'border-[#ff9500]/30' },
  very_high: { label: 'Very High Risk', short: 'Very High', color: '#FF3B30', text: 'text-[#d70015]', bg: 'bg-[#ff3b30]/10', ring: 'border-[#ff3b30]/25' },
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  const s = Math.floor((Date.now() - d.getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`
  return d.toLocaleDateString()
}

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export const SOURCE_LABEL: Record<string, string> = {
  text: 'Pasted text',
  message: 'WhatsApp/Telegram',
  url: 'Listing URL',
  pdf: 'Offer letter',
  image: 'Screenshot',
  imported: 'Imported job',
}
