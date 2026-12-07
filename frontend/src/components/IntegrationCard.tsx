import { motion } from 'framer-motion'
import { CheckCircle2, Clock, FileUp, Link2, Plug, Rss, Settings2, Unplug } from 'lucide-react'
import type { Board } from '../lib/types'
import { cn, timeAgo } from '../lib/utils'
import { Button } from './ui'

const BRAND: Record<string, { bg: string; fg: string; mark: string }> = {
  linkedin: { bg: '#0A66C2', fg: '#fff', mark: 'in' },
  indeed: { bg: '#2557A7', fg: '#fff', mark: 'id' },
  internshala: { bg: '#00A5EC', fg: '#fff', mark: 'IS' },
  superset: { bg: '#5B3FD9', fg: '#fff', mark: 'S' },
  other: { bg: '#16274F', fg: '#8EC5FF', mark: '+' },
}

const STATUS_STYLE: Record<string, string> = {
  Connected: 'border-emerald-500/30 bg-emerald-500/10 text-green-700',
  Supported: 'border-brand-600/30 bg-brand-500/10 text-brand-700',
  'Integration Pending': 'border-amber-400/30 bg-amber-400/10 text-amber-700',
  'Awaiting Authorization': 'border-amber-400/30 bg-amber-400/10 text-amber-700',
  'Manual Import Available': 'border-slate-400/25 bg-slate-400/10 text-fg',
  Error: 'border-red-500/30 bg-red-500/10 text-red-600',
}

const METHOD_LABEL: Record<string, { label: string; icon: typeof Plug }> = {
  oauth: { label: 'OAuth', icon: Plug },
  api: { label: 'Official API', icon: Plug },
  feed: { label: 'Job feed', icon: Rss },
  csv: { label: 'CSV import', icon: FileUp },
  url: { label: 'Manual URL', icon: Link2 },
}

/** Monogram tile in the platform's colour. Official logos aren't bundled; add licensed assets in /public if you have them. */
export function PlatformMark({ slug, size = 44 }: { slug: string; size?: number }) {
  const b = BRAND[slug] ?? BRAND.other
  return (
    <div className="grid shrink-0 place-items-center rounded-xl font-display font-extrabold" style={{ width: size, height: size, background: b.bg, color: b.fg, fontSize: size * 0.36 }}>
      {b.mark}
    </div>
  )
}

export default function IntegrationCard({
  board,
  onConnect,
  onConfigure,
  onDisconnect,
  onImport,
  onSync,
}: {
  board: Board
  onConnect: (b: Board) => void
  onConfigure: (b: Board) => void
  onDisconnect: (b: Board) => void
  onImport: (b: Board) => void
  onSync: (b: Board) => void
}) {
  const integ = board.integration
  const connected = integ?.status === 'connected'
  return (
    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={cn('card card-hover flex flex-col p-5', !board.is_enabled && 'opacity-60')}>
      <div className="flex items-start gap-3">
        <PlatformMark slug={board.slug} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold">{board.name}</h3>
            <span className={cn('chip', STATUS_STYLE[board.status_label] ?? STATUS_STYLE['Manual Import Available'])}>
              {connected && <CheckCircle2 className="h-3 w-3" />}
              {board.status_label}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-fg3">{board.description}</p>
        </div>
      </div>

      <p className="mt-4 rounded-xl bg-canvas p-3 text-xs leading-relaxed text-fg2">{integ?.last_error && integ.status !== 'awaiting_authorization' ? integ.last_error : board.status_note}</p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {board.methods.map((m) => {
          const ml = METHOD_LABEL[m]
          const unavailable = (m === 'oauth' || m === 'api') && !board.api_configured
          return (
            <span key={m} className={cn('chip border-black/10', unavailable ? 'bg-transparent text-fg3 line-through' : 'bg-fill text-fg')} title={unavailable ? 'Requires partner credentials on the server' : undefined}>
              <ml.icon className="h-3 w-3" /> {ml.label}
            </span>
          )
        })}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ['Imported', board.stats.jobs_imported],
          ['Scanned', board.stats.jobs_scanned],
          ['Suspicious', board.stats.suspicious_found],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-canvas py-2.5">
            <dd className={cn('tabular-nums text-lg font-bold', k === 'Suspicious' && Number(v) > 0 ? 'text-orange-600' : 'text-fg')}>{v}</dd>
            <dt className="text-[12px] text-fg3">{k}</dt>
          </div>
        ))}
      </dl>

      <p className="mt-3 flex items-center gap-1.5 text-xs text-fg3">
        <Clock className="h-3.5 w-3.5" /> Last sync: {timeAgo(integ?.last_sync_at)}
        {integ?.sync_interval_minutes && <span className="ml-auto">Auto-sync every {integ.sync_interval_minutes >= 60 ? `${integ.sync_interval_minutes / 60}h` : `${integ.sync_interval_minutes}m`}</span>}
      </p>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-black/[0.06] pt-4">
        {!integ ? (
          <Button size="sm" icon={Plug} onClick={() => onConnect(board)} disabled={!board.is_enabled}>
            Connect
          </Button>
        ) : (
          <>
            {board.methods.includes('csv') && (
              <Button size="sm" variant="secondary" icon={FileUp} onClick={() => onImport(board)}>
                Import
              </Button>
            )}
            {integ.method === 'feed' && (
              <Button size="sm" variant="secondary" icon={Rss} onClick={() => onSync(board)}>
                Sync now
              </Button>
            )}
            <Button size="sm" variant="ghost" icon={Settings2} onClick={() => onConfigure(board)}>
              Configure
            </Button>
            <Button size="sm" variant="ghost" icon={Unplug} onClick={() => onDisconnect(board)} className="ml-auto text-fg3 hover:text-red-600">
              Disconnect
            </Button>
          </>
        )}
        {!integ && board.methods.includes('csv') && (
          <Button size="sm" variant="ghost" icon={FileUp} onClick={() => onImport(board)} disabled={!board.is_enabled}>
            Import CSV
          </Button>
        )}
      </div>
    </motion.div>
  )
}
