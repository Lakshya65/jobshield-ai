import { AnimatePresence, motion } from 'framer-motion'
import { FileText, Image as ImageIcon, Link2, MessageCircle, ScanSearch, Type, Upload } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { api, errorMessage } from '../lib/api'
import type { Scan } from '../lib/types'
import { cn } from '../lib/utils'
import { Banner, Button, Field } from './ui'

type Mode = 'text' | 'message' | 'url' | 'document'

const MODES: { id: Mode; label: string; icon: typeof Type }[] = [
  { id: 'text', label: 'Job description', icon: Type },
  { id: 'message', label: 'WhatsApp / Telegram', icon: MessageCircle },
  { id: 'url', label: 'Listing URL', icon: Link2 },
  { id: 'document', label: 'PDF / Screenshot', icon: Upload },
]

const SAMPLE = {
  text: {
    job_title: 'Work From Home Data Entry',
    company_name: 'Amazon Hiring Team',
    description:
      'URGENT HIRING!! Amazon is hiring freshers for data entry work from home. No interview, selection guaranteed. Earn Rs 35,000 per week. Pay a refundable registration fee of Rs 1,499 via Google Pay to confirm your seat. Contact amazon.hr.desk@gmail.com',
  },
  message:
    'Hello dear, I am Priya from HR. Your profile is selected for part time job. Like YouTube videos and earn Rs 3000 daily. Daily payment guaranteed. Join our Telegram @tasks_hr_official. Pay Rs 999 for joining kit.',
}

export default function JobScannerForm({ onResult, initialMode = 'text' }: { onResult: (s: Scan & { extracted_text?: string }) => void; initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [f, setF] = useState({
    job_title: '',
    description: '',
    company_name: '',
    company_website: '',
    recruiter_name: '',
    recruiter_email: '',
    recruiter_phone: '',
    salary: '',
    location: '',
    listing_url: '',
    url: '',
  })
  const [file, setFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))

  const validate = () => {
    const e: Record<string, string> = {}
    if ((mode === 'text' || mode === 'message') && f.description.trim().length < 20 && !f.company_name && !f.recruiter_email)
      e.description = 'Paste at least 20 characters, or add company / recruiter details.'
    if (mode === 'url' && !/^https?:\/\/.+\..+/.test(f.url.trim())) e.url = 'Enter a valid URL starting with http:// or https://'
    if (mode === 'document' && !file) e.file = 'Choose a PDF or image file.'
    if (f.recruiter_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.recruiter_email)) e.recruiter_email = 'Enter a valid email'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!validate()) return
    setLoading(true)
    try {
      let data: Scan
      if (mode === 'url') {
        data = (await api.post('/api/scans/url', { url: f.url.trim(), company_name: f.company_name || null })).data
      } else if (mode === 'document') {
        const fd = new FormData()
        fd.append('file', file!)
        if (f.company_name) fd.append('company_name', f.company_name)
        if (f.company_website) fd.append('company_website', f.company_website)
        if (f.recruiter_email) fd.append('recruiter_email', f.recruiter_email)
        data = (await api.post('/api/scans/document', fd)).data
      } else {
        const body = Object.fromEntries(
          Object.entries({ ...f, source_type: mode }).filter(([k, v]) => k !== 'url' && v !== ''),
        )
        data = (await api.post('/api/scans/text', body)).data
      }
      toast.success(`Analysis complete: ${data.risk_score}/100`)
      onResult(data)
    } catch (err) {
      toast.error(errorMessage(err, 'Scan failed'))
    } finally {
      setLoading(false)
    }
  }

  const loadSample = () => {
    if (mode === 'message') setF((s) => ({ ...s, description: SAMPLE.message }))
    else setF((s) => ({ ...s, ...SAMPLE.text }))
  }

  return (
    <form onSubmit={submit} className="card relative overflow-hidden p-5 sm:p-6">
      {loading && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-white/50">
          <div className="absolute inset-x-0 h-0.5 animate-scan bg-gradient-to-r from-transparent via-brand-600 to-transparent shadow-[0_0_16px_rgba(0,113,227,.6)]" />
        </div>
      )}
      <div className="segmented mb-6 flex w-full">
        {MODES.map((m) => (
          <button
            type="button"
            key={m.id}
            onClick={() => {
              setMode(m.id)
              setErrors({})
            }}
            className={cn('tab flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap', mode === m.id && 'tab-active')}
          >
            <m.icon className="h-4 w-4" /> <span className="hidden sm:inline">{m.label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={mode} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} className="space-y-4">
          {(mode === 'text' || mode === 'message') && (
            <>
              {mode === 'text' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Job title">
                    <input className="input" value={f.job_title} onChange={set('job_title')} placeholder="e.g. Data Analyst Intern" />
                  </Field>
                  <Field label="Salary / stipend">
                    <input className="input" value={f.salary} onChange={set('salary')} placeholder="e.g. ₹15,000/month" />
                  </Field>
                </div>
              )}
              <Field label={mode === 'message' ? 'Recruitment message' : 'Job description'} error={errors.description}>
                <textarea
                  className="input min-h-[180px] resize-y font-[inherit] leading-relaxed"
                  value={f.description}
                  onChange={set('description')}
                  placeholder={mode === 'message' ? 'Paste the full WhatsApp / Telegram / SMS message…' : 'Paste the full job description…'}
                />
              </Field>
            </>
          )}
          {mode === 'url' && (
            <>
              <Field label="Job listing URL" error={errors.url} hint="Company career pages work best. Sites that prohibit automated access (LinkedIn, Indeed…) are never fetched.">
                <input className="input" value={f.url} onChange={set('url')} placeholder="https://company.com/careers/role" />
              </Field>
              <Banner icon={Link2}>We respect robots.txt and parse structured JobPosting data when the page provides it.</Banner>
            </>
          )}
          {mode === 'document' && (
            <div>
              <span className="label">Offer letter, screenshot or recruitment document</span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  setFile(e.dataTransfer.files?.[0] ?? null)
                }}
                className={cn(
                  'flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition',
                  errors.file ? 'border-red-500/40' : 'border-black/10 hover:border-brand-600/40 hover:bg-brand-500/[0.03]',
                )}
              >
                {file ? (
                  file.type.includes('pdf') ? <FileText className="h-8 w-8 text-brand-700" /> : <ImageIcon className="h-8 w-8 text-brand-700" />
                ) : (
                  <Upload className="h-8 w-8 text-fg3" />
                )}
                <span className="text-sm font-medium text-fg">{file ? file.name : 'Drop a file here or click to browse'}</span>
                <span className="text-xs text-fg3">PDF, PNG, JPG or WEBP · max 4 MB · screenshots use OCR where available</span>
              </button>
              <input ref={fileRef} type="file" accept=".pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              {errors.file && <p className="mt-1 text-xs text-red-600">{errors.file}</p>}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <details className="group mt-5 rounded-xl border border-black/[0.06] bg-canvas p-4" open={mode === 'text'}>
        <summary className="cursor-pointer select-none text-sm font-medium text-fg">Company & recruiter details <span className="text-fg3">(improves verification)</span></summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Company name">
            <input className="input" value={f.company_name} onChange={set('company_name')} placeholder="Company as named in the listing" />
          </Field>
          {mode !== 'url' && (
            <Field label="Company website">
              <input className="input" value={f.company_website} onChange={set('company_website')} placeholder="company.com" />
            </Field>
          )}
          {(mode === 'text' || mode === 'message') && (
            <>
              <Field label="Recruiter name">
                <input className="input" value={f.recruiter_name} onChange={set('recruiter_name')} />
              </Field>
              <Field label="Location">
                <input className="input" value={f.location} onChange={set('location')} placeholder="City / Remote" />
              </Field>
              <Field label="Recruiter phone">
                <input className="input" value={f.recruiter_phone} onChange={set('recruiter_phone')} />
              </Field>
            </>
          )}
          {mode !== 'url' && (
            <Field label="Recruiter email" error={errors.recruiter_email}>
              <input className="input" value={f.recruiter_email} onChange={set('recruiter_email')} placeholder="hr@company.com" />
            </Field>
          )}
        </div>
      </details>

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        {(mode === 'text' || mode === 'message') ? (
          <button type="button" onClick={loadSample} className="text-left text-xs text-fg3 underline-offset-4 hover:text-brand-700 hover:underline">
            Load a sample scam message
          </button>
        ) : (
          <span />
        )}
        <Button type="submit" size="lg" icon={ScanSearch} loading={loading}>
          {loading ? 'Analysing…' : 'Analyse for fraud'}
        </Button>
      </div>
    </form>
  )
}
