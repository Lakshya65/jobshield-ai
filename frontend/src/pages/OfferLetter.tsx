import { CheckCircle2, FileText, IndianRupee, KeyRound, Mail, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import AnalysisReport from '../components/AnalysisReport'
import JobScannerForm from '../components/JobScannerForm'
import { Button, PageHeader } from '../components/ui'
import type { Scan } from '../lib/types'

const CHECKS = [
  { icon: IndianRupee, t: 'Registration, joining, training or security-deposit fees' },
  { icon: ShieldAlert, t: 'Upfront bond payments and payment deadlines' },
  { icon: KeyRound, t: 'Requests for OTPs, bank or card details, Aadhaar/PAN' },
  { icon: Mail, t: 'Free-mail HR contacts and brand impersonation' },
  { icon: CheckCircle2, t: 'Unrealistic salary claims for the role' },
]

export default function OfferLetter() {
  const [scan, setScan] = useState<(Scan & { extracted_text?: string }) | null>(null)
  return (
    <>
      <PageHeader icon={FileText} title="Offer Letter Scanner" subtitle="Upload a PDF offer letter (or a screenshot). We extract the text and look for clauses scammers rely on." />
      {!scan ? (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <JobScannerForm initialMode="document" onResult={setScan} />
          </div>
          <aside className="card p-5">
            <p className="label">What we check</p>
            <ul className="mt-3 space-y-3">
              {CHECKS.map((c) => (
                <li key={c.t} className="flex gap-3 text-sm text-fg">
                  <c.icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /> {c.t}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-fg3">Files are stored privately for your records and are never shared.</p>
          </aside>
        </div>
      ) : (
        <>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-semibold">{scan.title}</h2>
            <Button variant="outline" onClick={() => setScan(null)}>Scan another</Button>
          </div>
          <AnalysisReport report={scan.report} />
          {scan.extracted_text && (
            <details className="card mt-5 p-5">
              <summary className="cursor-pointer text-sm font-semibold text-fg">Extracted text</summary>
              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap font-sans text-sm text-fg2">{scan.extracted_text}</pre>
            </details>
          )}
        </>
      )}
    </>
  )
}
