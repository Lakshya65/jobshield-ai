import { Bell, CheckCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { NotificationItem } from '../components/NotificationPanel'
import { Button, EmptyState, ErrorState, PageHeader } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { Notification } from '../lib/types'
import { cn } from '../lib/utils'

export default function Notifications() {
  const [items, setItems] = useState<Notification[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const navigate = useNavigate()

  const load = useCallback(() => {
    setError(null)
    api.get(`/api/notifications?limit=200&unread_only=${unreadOnly}`).then((r) => setItems(r.data.items)).catch((e) => setError(errorMessage(e)))
  }, [unreadOnly])
  useEffect(load, [load])

  const read = async (n: Notification) => {
    if (!n.is_read) await api.post(`/api/notifications/${n.id}/read`).catch(() => {})
    if (n.link) navigate(n.link)
    else load()
  }
  const del = async (n: Notification) => {
    try {
      await api.delete(`/api/notifications/${n.id}`)
      setItems((xs) => xs?.filter((x) => x.id !== n.id) ?? null)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  const readAll = async () => {
    await api.post('/api/notifications/read-all')
    toast.success('All marked as read')
    load()
  }

  return (
    <>
      <PageHeader icon={Bell} title="Notifications" subtitle="High-risk alerts, suspicious listings, sync results and scan completions." actions={<Button variant="outline" icon={CheckCheck} onClick={readAll}>Mark all read</Button>} />
      <div className="segmented mb-5">
        <button className={cn('tab', !unreadOnly && 'tab-active')} onClick={() => setUnreadOnly(false)}>All</button>
        <button className={cn('tab', unreadOnly && 'tab-active')} onClick={() => setUnreadOnly(true)}>Unread</button>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !items ? (
        <LoadingSkeleton variant="table" />
      ) : items.length === 0 ? (
        <div className="card"><EmptyState icon={Bell} title="No notifications" message="You're all caught up." /></div>
      ) : (
        <div className="card divide-y divide-black/[0.06] p-2">{items.map((n) => <NotificationItem key={n.id} n={n} onRead={read} onDelete={del} />)}</div>
      )}
    </>
  )
}
