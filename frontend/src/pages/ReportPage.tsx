import { ArrowLeft, Flag, Printer, ScanSearch, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AnalysisReport from '../components/AnalysisReport'
import LoadingSkeleton from '../components/LoadingSkeleton'
import { Button, ErrorState } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { Scan } from '../lib/types'
import { fmtDate, SOURCE_LABEL } from '../lib/utils'
import { ReportModal } from './Community'

export default function ReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [scan, setScan] = useState<Scan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reporting, setReporting] = useState(false)

  const load = useCallback(() => {
    setError(null)
    api.get(`/api/scans/${id}`).then((r) => setScan(r.data)).catch((e) => setError(errorMessage(e, 'Report not found')))
  }, [id])
  useEffect(load, [load])

  const remove = async () => {
    if (!confirm('Delete this scan report? This cannot be undone.')) return
    try {
      await api.delete(`/api/scans/${id}`)
      toast.success('Report deleted')
      navigate('/history')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-sm text-fg2 hover:text-fg">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" icon={Printer} onClick={() => window.print()}>Print / PDF</Button>
          <Button size="sm" variant="outline" icon={Flag} onClick={() => setReporting(true)} disabled={!scan}>Report to community</Button>
          <Link to="/scan"><Button size="sm" icon={ScanSearch}>New scan</Button></Link>
        </div>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !scan ? (
        <LoadingSkeleton variant="report" />
      ) : (
        <>
          <div className="mb-5">
            <p className="text-[13px] text-fg3">
              AI Fraud Analysis Report · {SOURCE_LABEL[scan.source_type] ?? scan.source_type} · {fmtDate(scan.created_at)}
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{scan.title}</h1>
            {scan.company_name && <p className="text-fg2">{scan.company_name}</p>}
          </div>
          <AnalysisReport
            report={scan.report}
            actions={
              <Button size="sm" variant="danger" icon={Trash2} onClick={remove}>Delete</Button>
            }
          />
          {scan.input_excerpt && (
            <details className="card mt-5 p-5">
              <summary className="cursor-pointer text-sm font-semibold text-fg">Analysed text</summary>
              <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-sm text-fg2">{scan.input_excerpt}</pre>
            </details>
          )}
          <ReportModal open={reporting} onClose={() => setReporting(false)} scan={scan} />
        </>
      )}
    </>
  )
}
