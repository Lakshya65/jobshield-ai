import { Bell, Menu, ScanSearch, Search } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Notification } from '../lib/types'
import NotificationPanel from './NotificationPanel'
import { Button, Logo } from './ui'

export default function Navbar({ onMenu }: { onMenu: () => void }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notification[]>([])
  const [unread, setUnread] = useState(0)
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const location = useLocation()

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/api/notifications?limit=10')
      setItems(data.items)
      setUnread(data.unread)
    } catch {
      /* silent: navbar should not toast */
    }
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [load, location.pathname])

  const search = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) navigate(`/jobs?q=${encodeURIComponent(q.trim())}`)
  }

  return (
    <header className="sticky top-0 z-20 border-b border-black/[0.06] bg-[rgba(245,245,247,0.72)] backdrop-blur-2xl backdrop-saturate-[1.8]">
      <div className="flex h-[52px] items-center gap-3 px-4 sm:px-8">
        <button onClick={onMenu} className="rounded-lg p-2 text-fg2 hover:bg-black/[0.04] hover:text-fg lg:hidden" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <Logo compact className="lg:hidden" />
        <form onSubmit={search} className="relative hidden max-w-md flex-1 sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search jobs or companies…" className="h-9 w-full rounded-[10px] bg-black/[0.05] pl-9 pr-3 text-[14px] text-fg outline-none placeholder:text-fg3 focus:bg-white focus:ring-4 focus:ring-brand-600/15" />
        </form>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" icon={ScanSearch} onClick={() => navigate('/scan')} className="hidden sm:inline-flex">
            Scan New Job
          </Button>
          <div className="relative">
            <button onClick={() => setOpen((o) => !o)} className="relative rounded-full p-2 text-fg2 hover:bg-black/[0.05] hover:text-fg" aria-label="Notifications">
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff3b30] px-1 text-[10px] font-semibold text-white">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
            <NotificationPanel open={open} items={items} onClose={() => setOpen(false)} onChanged={load} />
          </div>
        </div>
      </div>
    </header>
  )
}
