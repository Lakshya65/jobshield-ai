import { motion } from 'framer-motion'
import { Briefcase, Calendar, ExternalLink, FileSearch, IndianRupee, MapPin, RefreshCw, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Job } from '../lib/types'
import { cn, fmtDate, RISK } from '../lib/utils'
import RiskScoreBadge from './RiskScoreBadge'
import { Button } from './ui'

export default function JobCard({ job, onRescan, onDelete, busy }: { job: Job; onRescan: (j: Job) => void; onDelete: (j: Job) => void; busy?: boolean }) {
  const accent = job.risk_level ? RISK[job.risk_level].color : '#3A4F86'
  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card card-hover relative overflow-hidden p-5">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} />
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip border-black/10 bg-fill text-fg2">{job.platform}</span>
            {job.is_demo && <span className="chip border-indigo-500/30 bg-indigo-500/10 text-indigo-500">Demo data</span>}
            {job.scan_status === 'failed' && <span className="chip border-red-500/30 bg-red-500/10 text-red-600">Scan failed</span>}
          </div>
          <h3 className="mt-2 truncate text-base font-semibold text-fg">{job.title}</h3>
          <p className="text-sm text-fg2">{job.company_name ?? 'Unknown company'}</p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-fg2">
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> {job.location ?? '—'}
            </span>
            <span className="flex items-center gap-1">
              <IndianRupee className="h-3.5 w-3.5" /> {job.salary ?? 'Not stated'}
            </span>
            <span className="flex items-center gap-1">
              <Briefcase className="h-3.5 w-3.5" /> {job.employment_type ?? '—'}
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" /> {fmtDate(job.date_posted ?? job.imported_at)}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-row items-center gap-3 md:flex-col md:items-end">
          <RiskScoreBadge level={job.risk_level} score={job.risk_score} />
          <span className={cn('text-xs', job.scan_status === 'scanned' ? 'text-fg3' : 'text-amber-700')}>
            {job.scan_status === 'scanned' ? 'AI scanned' : job.scan_status === 'pending' ? 'Awaiting scan' : 'Retry needed'}
          </span>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-black/[0.06] pt-3">
        {job.latest_scan_id && (
          <Link to={`/reports/${job.latest_scan_id}`}>
            <Button size="sm" variant="secondary" icon={FileSearch}>
              View report
            </Button>
          </Link>
        )}
        <Button size="sm" variant="ghost" icon={RefreshCw} loading={busy} onClick={() => onRescan(job)}>
          {job.scan_status === 'scanned' ? 'Rescan' : 'Scan now'}
        </Button>
        {job.listing_url && (
          <a href={job.listing_url} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="ghost" icon={ExternalLink}>
              Listing
            </Button>
          </a>
        )}
        <Button size="sm" variant="ghost" icon={Trash2} onClick={() => onDelete(job)} className="ml-auto text-fg3 hover:text-red-600">
          Remove
        </Button>
      </div>
    </motion.article>
  )
}
