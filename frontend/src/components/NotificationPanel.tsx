import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, Info, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Notification } from '../lib/types'
import { cn, timeAgo } from '../lib/utils'
import { EmptyState } from './ui'

export const KIND_ICON: Record<string, { icon: typeof Bell; cls: string }> = {
  high_risk: { icon: ShieldAlert, cls: 'text-red-600 bg-red-500/10' },
  suspicious: { icon: AlertTriangle, cls: 'text-amber-700 bg-amber-400/10' },
  sync: { icon: RefreshCw, cls: 'text-indigo-500 bg-indigo-500/10' },
  scan_complete: { icon: CheckCircle2, cls: 'text-green-700 bg-emerald-500/10' },
  report: { icon: Info, cls: 'text-brand-700 bg-brand-500/10' },
  system: { icon: Bell, cls: 'text-brand-700 bg-brand-500/10' },
}

export function NotificationItem({ n, onRead, onDelete }: { n: Notification; onRead: (n: Notification) => void; onDelete?: (n: Notification) => void }) {
  const k = KIND_ICON[n.kind] ?? KIND_ICON.system
  const Icon = k.icon
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onRead(n)}
      onKeyDown={(e) => e.key === 'Enter' && onRead(n)}
      className={cn('group flex cursor-pointer gap-3 rounded-xl p-3 transition hover:bg-black/[0.03]', !n.is_read && 'bg-brand-500/[0.04]')}
    >
      <div className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', k.cls)}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className={cn('text-sm', n.is_read ? 'text-fg' : 'font-semibold text-fg')}>{n.title}</p>
          {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-fg2">{n.message}</p>
        <p className="mt-1 text-[11px] text-fg3">{timeAgo(n.created_at)}</p>
      </div>
      {onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDelete(n)
          }}
          className="self-start rounded-lg p-1 text-fg3 opacity-0 transition hover:text-red-600 group-hover:opacity-100"
          aria-label="Delete notification"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

export default function NotificationPanel({ open, items, onClose, onChanged }: { open: boolean; items: Notification[]; onClose: () => void; onChanged: () => void }) {
  const navigate = useNavigate()
  const read = async (n: Notification) => {
    if (!n.is_read) await api.post(`/api/notifications/${n.id}/read`).catch(() => {})
    onChanged()
    onClose()
    if (n.link) navigate(n.link)
  }
  const readAll = async () => {
    await api.post('/api/notifications/read-all').catch(() => {})
    onChanged()
  }
  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            className="card absolute right-0 top-12 z-50 w-[min(380px,calc(100vw-2rem))] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-3">
              <p className="text-sm font-semibold text-fg">Notifications</p>
              <button onClick={readAll} className="flex items-center gap-1 text-xs text-brand-700 hover:text-brand-700">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            </div>
            <div className="max-h-[420px] overflow-y-auto p-2">
              {items.length === 0 ? (
                <EmptyState icon={Bell} title="All caught up" message="Alerts about risky listings and syncs will appear here." />
              ) : (
                items.slice(0, 8).map((n) => <NotificationItem key={n.id} n={n} onRead={read} />)
              )}
            </div>
            <button
              onClick={() => {
                onClose()
                navigate('/notifications')
              }}
              className="w-full border-t border-black/[0.06] py-2.5 text-center text-xs font-medium text-fg2 hover:bg-black/[0.03] hover:text-fg"
            >
              View all notifications
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
