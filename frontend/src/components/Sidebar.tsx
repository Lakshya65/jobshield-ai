import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  Building2,
  FileText,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Plug,
  ScanSearch,
  Settings,
  ShieldHalf,
  Users,
  X,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { cn } from '../lib/utils'
import { Logo } from './ui'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/scan', label: 'AI Job Scanner', icon: ScanSearch },
  { to: '/jobs', label: 'Job Monitor', icon: ListChecks },
  { to: '/job-boards', label: 'My Job Boards', icon: Plug },
  { to: '/offer-letter', label: 'Offer Letter Scanner', icon: FileText },
  { to: '/companies', label: 'Company Verification', icon: Building2 },
  { to: '/community', label: 'Community Reports', icon: Users },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-5">
        <Logo />
      </div>
      <nav className="flex-1 space-y-px overflow-y-auto px-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[14px] transition-colors',
                isActive ? 'bg-black/[0.07] font-medium text-fg' : 'text-fg hover:bg-black/[0.04]',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="h-[18px] w-[18px] text-brand-600" strokeWidth={isActive ? 2.1 : 1.8} />
                {label}
              </>
            )}
          </NavLink>
        ))}
        {user?.role === 'admin' && (
          <>
            <p className="px-2.5 pb-1 pt-5 text-[11px] font-semibold text-fg3">Administration</p>
            <NavLink
              to="/admin"
              onClick={onNavigate}
              className={({ isActive }) =>
                cn('flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[14px] transition-colors', isActive ? 'bg-black/[0.07] font-medium text-fg' : 'text-fg hover:bg-black/[0.04]')
              }
            >
              <ShieldHalf className="h-[18px] w-[18px] text-[#5856d6]" strokeWidth={1.8} /> Admin Console
            </NavLink>
          </>
        )}
      </nav>
      <div className="m-3 rounded-xl p-2.5 hover:bg-black/[0.04]">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-b from-[#a1a1a6] to-[#6e6e73] text-sm font-semibold text-white">
            {user?.full_name?.[0]?.toUpperCase() ?? '?'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium text-fg">{user?.full_name}</p>
            <p className="truncate text-xs text-fg3">{user?.email}</p>
          </div>
          <button onClick={logout} title="Sign out" className="rounded-lg p-1.5 text-fg3 hover:bg-black/[0.04] hover:text-red-600">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-black/[0.08] bg-[#f5f5f7]/80 backdrop-blur-2xl backdrop-saturate-150 lg:block">
        <NavItems />
      </aside>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/25" onClick={onClose} />
            <motion.aside
              className="absolute inset-y-0 left-0 w-72 bg-[#f5f5f7]/95 backdrop-blur-2xl"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            >
              <button onClick={onClose} className="absolute right-3 top-5 rounded-lg p-1 text-fg2 hover:text-fg" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
              <NavItems onNavigate={onClose} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
