import { BadgeAlert, Brain, Building2, Mail, ScanSearch } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import JobScannerForm from '../components/JobScannerForm'
import { PageHeader } from '../components/ui'

const TIPS = [
  { icon: BadgeAlert, t: 'Fees are the #1 red flag', d: 'Real employers never charge registration, training, laptop or joining fees.' },
  { icon: Mail, t: 'Check the sender', d: 'Big brands recruit from corporate domains, not @gmail.com or @yahoo.com.' },
  { icon: Building2, t: 'Verify independently', d: "Find the role on the company's official careers page, not via links you were sent." },
  { icon: Brain, t: 'How we score', d: 'ML text model + fraud rules + company/recruiter checks → one explained 0–100 score.' },
]

export default function Scanner() {
  const navigate = useNavigate()
  return (
    <>
      <PageHeader icon={ScanSearch} title="AI Job Scanner" subtitle="Paste a job description or recruiter message, submit a listing URL, or upload an offer letter or screenshot." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <JobScannerForm onResult={(s) => navigate(`/reports/${s.id}`, { state: { fresh: true } })} />
        </div>
        <aside className="space-y-3">
          {TIPS.map((x) => (
            <div key={x.t} className="card flex gap-3 p-4">
              <x.icon className="mt-0.5 h-5 w-5 shrink-0 text-indigo-500" />
              <div>
                <p className="text-sm font-semibold text-fg">{x.t}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-fg2">{x.d}</p>
              </div>
            </div>
          ))}
        </aside>
      </div>
    </>
  )
}
