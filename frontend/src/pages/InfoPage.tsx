import { ArrowLeft, Compass } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, Logo } from '../components/ui'

const PAGES: Record<string, { title: string; body: ReactNode }> = {
  about: {
    title: 'About JobShield AI',
    body: (
      <>
        <p>JobShield AI helps students, freshers and professionals spot fraudulent job postings, fake internships, suspicious recruiters and fake offer letters.</p>
        <p>It combines a machine-learning text classifier with transparent rule-based fraud indicators and company/recruiter verification, and explains every score so you can make your own informed decision.</p>
        <p>Risk scores are model-generated assessments, not guarantees. Always verify opportunities directly with the employer through official channels.</p>
      </>
    ),
  },
  contact: {
    title: 'Contact',
    body: (
      <>
        <p>Questions, feedback or a scam to report? Signed-in users can use <Link to="/community" className="text-brand-700 underline">Community Reporting</Link>.</p>
        <p>For project enquiries, contact the project maintainers through the repository or your institution.</p>
        <p>If you have lost money to a job scam in India, report it immediately at <a className="text-brand-700 underline" href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer">cybercrime.gov.in</a> or call the national helpline 1930.</p>
      </>
    ),
  },
  privacy: {
    title: 'Privacy Policy',
    body: (
      <>
        <p><strong>What we store:</strong> your account details, the job information you submit or import, scan results, uploaded documents and community reports.</p>
        <p><strong>What we never store:</strong> passwords for LinkedIn, Indeed, Internshala, Superset or any other job board. Third-party access tokens (where an official integration exists) are encrypted at rest.</p>
        <p><strong>How we use it:</strong> only to analyse listings for fraud risk, show your dashboard and send alerts you have enabled. Uploaded files are visible only to you and, for community reports, to administrators reviewing them.</p>
        <p><strong>Your control:</strong> you can delete scans, imported jobs and integrations at any time from within the app.</p>
        <p className="text-sm text-fg3">This is a template policy for an academic project; adapt it with legal advice before public deployment.</p>
      </>
    ),
  },
  terms: {
    title: 'Terms of Use',
    body: (
      <>
        <p>JobShield AI provides automated, model-generated risk assessments for informational purposes. It does not guarantee that any listing is safe or fraudulent.</p>
        <p>You agree to only import data you are authorised to access and to comply with the terms of the job platforms you use. Automated scraping of third-party job boards is not supported.</p>
        <p>Community reports must be truthful. Reports are reviewed by administrators and unverified reports are never presented as confirmed fraud.</p>
        <p className="text-sm text-fg3">Template terms for an academic project; review before public deployment.</p>
      </>
    ),
  },
}

export default function InfoPage({ page }: { page: keyof typeof PAGES }) {
  const p = PAGES[page]
  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <Link to="/" className="mb-10 inline-block"><Logo /></Link>
      <h1 className="text-3xl font-bold">{p.title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-fg">{p.body}</div>
      <Link to="/" className="mt-10 inline-flex items-center gap-1.5 text-sm text-brand-700"><ArrowLeft className="h-4 w-4" /> Back home</Link>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center text-center">
      <div>
        <Compass className="mx-auto h-12 w-12 text-fg3" />
        <h1 className="mt-4 text-3xl font-bold">Page not found</h1>
        <p className="mt-2 text-fg2">The page you’re looking for doesn’t exist.</p>
        <Link to="/" className="mt-6 inline-block"><Button>Go home</Button></Link>
      </div>
    </div>
  )
}
