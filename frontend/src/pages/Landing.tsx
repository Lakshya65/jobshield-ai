import { motion } from 'framer-motion'
import { Bell, Brain, Building2, FileSearch, FileText, Lock, Plug, ScanSearch, ShieldAlert, Upload, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PlatformMark } from '../components/IntegrationCard'
import { ArrowLink, Button, Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { cn } from '../lib/utils'

const EASE = [0.28, 0.11, 0.32, 1] as const

function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 36 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.9, ease: EASE, delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

const STEPS = [
  { icon: Upload, title: 'Submit or connect.', text: 'Paste a listing or recruiter message, upload an offer letter or screenshot, or import jobs from your boards.' },
  { icon: ScanSearch, title: 'AI analyses it.', text: 'A text classifier, dozens of fraud rules, salary sanity checks and company and recruiter verification, all in seconds.' },
  { icon: FileSearch, title: 'Get a clear answer.', text: 'A 0–100 risk score with the evidence behind it, the phrases that mattered and what to do next.' },
]

const FEATURES = [
  { icon: Brain, color: 'text-[#5856d6]', title: 'Explainable AI.', text: 'Machine learning and transparent fraud rules, with every point of the score accounted for.', span: 'md:col-span-2' },
  { icon: FileText, color: 'text-[#ff3b30]', title: 'Offer letter scanner.', text: 'Finds registration fees, deposits and requests for bank details hidden in PDFs.' },
  { icon: Building2, color: 'text-[#0071e3]', title: 'Company verification.', text: 'Domain age, HTTPS, brand impersonation and name/domain checks, each with its source.' },
  { icon: Bell, color: 'text-[#ff9500]', title: 'Alerts that matter.', text: 'Be notified the moment a listing crosses your personal risk threshold.' },
  { icon: Users, color: 'text-[#34c759]', title: 'Community, verified.', text: 'Report scams with evidence. Only admin-verified reports ever become warnings.' },
  { icon: Plug, color: 'text-[#0071e3]', title: 'Your job boards, one view.', text: 'Bring listings from LinkedIn, Indeed, Internshala, Superset and job feeds into a single monitor, using only authorised methods.', span: 'md:col-span-3' },
]

const DEMO_STATS = [
  { v: '12,400+', l: 'listings scanned' },
  { v: '1,850', l: 'high-risk flags' },
  { v: '94%', l: 'avoided a fee scam' },
  { v: '<3s', l: 'average analysis' },
]

const TESTIMONIALS = [
  { q: 'The offer letter scanner caught a “refundable security deposit” clause I had completely missed.', n: 'Ananya R.', r: 'B.Tech student' },
  { q: 'Seeing which phrases triggered the score made it easy to explain to my parents why we shouldn’t pay.', n: 'Karan M.', r: 'Fresher, Pune' },
  { q: 'We import our placement drive listings weekly and the dashboard flags anything odd for review.', n: 'Placement Cell', r: 'Engineering college' },
]

function ProductShot() {
  return (
    <div className="relative mx-auto max-w-[880px]">
      <div className="rounded-[28px] bg-white p-3 shadow-[0_40px_100px_-30px_rgba(0,0,0,.35)] ring-1 ring-black/[0.06]">
        <div className="flex items-center gap-1.5 px-3 pb-3 pt-1">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        </div>
        <div className="grid gap-6 rounded-[20px] bg-canvas p-6 text-left sm:grid-cols-[220px_1fr] sm:p-8">
          <div className="flex flex-col items-center justify-center rounded-[18px] bg-white p-6">
            <p className="text-[13px] text-fg3">Fraud risk score</p>
            <p className="mt-2 font-display text-[72px] font-semibold leading-none tracking-[-0.045em] text-[#ff3b30]">87</p>
            <span className="mt-3 rounded-full bg-[#ff3b30]/10 px-3 py-1 text-[13px] font-medium text-[#d70015]">Very High Risk</span>
          </div>
          <div>
            <p className="text-[13px] text-fg3">Example analysis · via WhatsApp</p>
            <p className="mt-1 text-[21px] font-semibold tracking-[-0.02em]">Data Entry – Work From Home</p>
            <div className="mt-4 space-y-2">
              {[
                'Payment requested: “refundable registration fee Rs 1,499”',
                '“Amazon” recruiter writing from a @gmail.com address',
                '“No interview, selection guaranteed”',
                '₹35,000/week for data entry is far above market',
              ].map((t, i) => (
                <motion.div
                  key={t}
                  initial={{ opacity: 0, x: 12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.3 + i * 0.12, duration: 0.6, ease: EASE }}
                  className="flex items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 text-[14px]"
                >
                  <ShieldAlert className={cn('h-4 w-4 shrink-0', i < 2 ? 'text-[#ff3b30]' : 'text-[#ff9500]')} /> {t}
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const go = (path: string) => navigate(user ? path : `/register?next=${encodeURIComponent(path)}`)

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      {/* Global nav */}
      <header className="sticky top-0 z-30 bg-[rgba(251,251,253,0.8)] backdrop-blur-2xl backdrop-saturate-[1.8]">
        <div className="mx-auto flex h-12 max-w-[1024px] items-center justify-between px-5 text-[12px]">
          <Link to="/" aria-label="JobShield AI home"><Logo compact /></Link>
          <nav className="hidden items-center gap-9 text-fg/80 md:flex">
            <a href="#how" className="hover:text-fg">How it works</a>
            <a href="#features" className="hover:text-fg">Features</a>
            <a href="#integrations" className="hover:text-fg">Integrations</a>
            <Link to="/about" className="hover:text-fg">About</Link>
          </nav>
          <div className="flex items-center gap-4">
            {user ? (
              <Button size="sm" onClick={() => navigate('/dashboard')} className="h-7 px-3 text-[12px]">Open dashboard</Button>
            ) : (
              <>
                <Link to="/login" className="text-fg/80 hover:text-fg">Sign in</Link>
                <Button size="sm" onClick={() => navigate('/register')} className="h-7 px-3 text-[12px]">Get Started</Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="px-5 pb-24 pt-16 text-center sm:pt-24">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE }}>
          <p className="text-eyebrow font-semibold text-[#bf4800]">JobShield AI</p>
          <h1 className="mx-auto mt-3 max-w-[900px] text-hero font-semibold">Never Fall for a Fake Job Again.</h1>
          <p className="mx-auto mt-5 max-w-[640px] text-[21px] leading-[1.38] tracking-[-0.01em] text-fg2 sm:text-[24px]">
            Your AI shield against fake jobs and internship scams. Scan any listing, message or offer letter and see exactly why it’s safe or suspicious.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Button size="lg" onClick={() => go('/dashboard')}>Get Started</Button>
            <Button size="lg" variant="outline" onClick={() => go('/scan')}>Scan a Job</Button>
          </div>
          <p className="mt-6 text-[13px] text-fg3">
            <Lock className="mr-1 inline h-3.5 w-3.5 -translate-y-px" /> Free for students. We never ask for your job-board passwords.
          </p>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 60, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1.2, ease: EASE, delay: 0.25 }} className="mt-16">
          <ProductShot />
          <p className="mt-5 text-[12px] text-fg3">Illustrative example. Scores are model-generated assessments, not guarantees.</p>
        </motion.div>
      </section>

      {/* How it works */}
      <section id="how" className="bg-canvas px-5 py-24 sm:py-32">
        <div className="mx-auto max-w-[1024px]">
          <Reveal>
            <h2 className="text-headline font-semibold">Three steps.<br /><span className="text-fg3">One clear answer.</span></h2>
          </Reveal>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 0.1} className="rounded-tile bg-white p-8">
                <s.icon className="h-8 w-8 text-brand-600" strokeWidth={1.6} />
                <p className="mt-10 text-[13px] font-semibold text-fg3">Step {i + 1}</p>
                <h3 className="mt-1 text-[24px] font-semibold leading-tight">{s.title}</h3>
                <p className="mt-3 text-[17px] leading-[1.47] text-fg2">{s.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Dark highlight */}
      <section className="bg-black px-5 py-24 text-center sm:py-32">
        <Reveal className="mx-auto max-w-[880px]">
          <h2 className="text-headline font-semibold text-[#f5f5f7]">Explainable by design.</h2>
          <p className="mx-auto mt-5 max-w-[620px] text-[21px] leading-[1.38] text-[#86868b]">
            Every score is broken down into the model’s prediction, the fraud rules that fired and the verification checks that ran. No black boxes.
          </p>
        </Reveal>
        <div className="mx-auto mt-16 grid max-w-[1024px] gap-px overflow-hidden rounded-tile bg-white/10 sm:grid-cols-3">
          {[
            ['45%', 'ML text classifier', 'TF-IDF features with Logistic Regression, Random Forest or XGBoost.'],
            ['35%', 'Fraud indicators', 'Fees, OTP requests, guaranteed selection, task scams and more.'],
            ['20%', 'Verification', 'Company domain, recruiter email and verified community reports.'],
          ].map(([v, t, d], i) => (
            <Reveal key={t} delay={i * 0.1} className="bg-[#161617] px-8 py-10 text-left">
              <p className="bg-gradient-to-r from-[#2997ff] to-[#a259ff] bg-clip-text font-display text-[56px] font-semibold leading-none tracking-[-0.04em] text-transparent">{v}</p>
              <p className="mt-4 text-[19px] font-semibold text-[#f5f5f7]">{t}</p>
              <p className="mt-1.5 text-[15px] leading-[1.47] text-[#86868b]">{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Features bento */}
      <section id="features" className="bg-canvas px-5 py-24 sm:py-32">
        <div className="mx-auto max-w-[1024px]">
          <Reveal>
            <h2 className="text-headline font-semibold">Get the highlights.</h2>
          </Reveal>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 0.08} className={cn('rounded-tile bg-white p-8 transition-transform duration-500 ease-apple hover:scale-[1.015]', f.span)}>
                <f.icon className={cn('h-9 w-9', f.color)} strokeWidth={1.5} />
                <h3 className="mt-8 text-[24px] font-semibold leading-tight">{f.title}</h3>
                <p className="mt-2 max-w-[520px] text-[17px] leading-[1.47] text-fg2">{f.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Integrations */}
      <section id="integrations" className="px-5 py-24 text-center sm:py-32">
        <Reveal className="mx-auto max-w-[760px]">
          <h2 className="text-headline font-semibold">Works with the boards you already use.</h2>
          <p className="mx-auto mt-5 text-[21px] leading-[1.38] text-fg2">
            Official APIs and OAuth where platforms allow it. CSV, feed and manual import everywhere else. Never scraping, never your passwords.
          </p>
          <div className="mt-6"><ArrowLink onClick={() => go('/job-boards')} className="text-[17px]">Connect your job boards</ArrowLink></div>
        </Reveal>
        <Reveal className="mx-auto mt-14 flex max-w-[760px] flex-wrap justify-center gap-8" delay={0.1}>
          {[['linkedin', 'LinkedIn'], ['indeed', 'Indeed'], ['internshala', 'Internshala'], ['superset', 'Superset'], ['other', 'Job feeds']].map(([s, n]) => (
            <div key={s} className="flex w-24 flex-col items-center gap-3">
              <PlatformMark slug={s} size={64} />
              <span className="text-[14px] text-fg2">{n}</span>
            </div>
          ))}
        </Reveal>
      </section>

      {/* Stats & voices (demo) */}
      <section className="bg-canvas px-5 py-24 sm:py-32">
        <div className="mx-auto max-w-[1024px]">
          <Reveal className="grid grid-cols-2 gap-y-10 text-center lg:grid-cols-4">
            {DEMO_STATS.map((s) => (
              <div key={s.l}>
                <p className="font-display text-[48px] font-semibold leading-none tracking-[-0.04em]">{s.v}<sup className="ml-0.5 align-super text-[14px] font-normal text-fg3">1</sup></p>
                <p className="mt-2 text-[15px] text-fg2">{s.l}</p>
              </div>
            ))}
          </Reveal>
          <div className="mt-16 grid gap-5 md:grid-cols-3">
            {TESTIMONIALS.map((t, i) => (
              <Reveal key={t.n} delay={i * 0.08} className="rounded-tile bg-white p-8">
                <blockquote className="text-[19px] font-semibold leading-[1.35] tracking-[-0.015em]">“{t.q}”</blockquote>
                <p className="mt-6 text-[14px] text-fg2">{t.n} · {t.r}<sup className="ml-0.5 text-fg3">1</sup></p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-5 py-24 text-center sm:py-32">
        <Reveal>
          <img src="/shield.svg" alt="" className="mx-auto h-16 w-16" />
          <h2 className="mt-6 text-headline font-semibold">Check your next opportunity.<br />In seconds.</h2>
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <Button size="lg" onClick={() => go('/scan')}>Scan a Job</Button>
            <Button size="lg" variant="outline" onClick={() => go('/dashboard')}>Get Started</Button>
          </div>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="bg-canvas px-5 pb-6 pt-8 text-[12px] leading-[1.33] text-fg2">
        <div className="mx-auto max-w-[1024px]">
          <ol className="space-y-2 border-b border-black/10 pb-5 text-fg3">
            <li>1. Demo data: statistics and testimonials on this page are illustrative figures and sample quotes, not real usage data.</li>
            <li>2. JobShield AI provides model-generated risk assessments based on the information provided. Always verify opportunities with the employer through official channels.</li>
            <li>3. Lost money to a job scam in India? Report it at cybercrime.gov.in or call 1930.</li>
          </ol>
          <div className="grid grid-cols-2 gap-8 border-b border-black/10 py-6 sm:grid-cols-4">
            {[
              ['Product', [['AI Job Scanner', '/scan'], ['Job Monitor', '/jobs'], ['Offer Letter Scanner', '/offer-letter'], ['Company Verification', '/companies']]],
              ['Account', [['Sign in', '/login'], ['Create account', '/register'], ['Dashboard', '/dashboard']]],
              ['JobShield AI', [['About', '/about'], ['Contact', '/contact']]],
              ['Legal', [['Privacy Policy', '/privacy'], ['Terms of Use', '/terms']]],
            ].map(([h, links]) => (
              <div key={h as string}>
                <p className="mb-2.5 font-semibold text-fg">{h as string}</p>
                <ul className="space-y-2">
                  {(links as string[][]).map(([l, to]) => (
                    <li key={to}><Link to={to} className="hover:text-fg hover:underline">{l}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="flex flex-col justify-between gap-2 pt-4 sm:flex-row">
            <p>Copyright © {new Date().getFullYear()} JobShield AI. All rights reserved.</p>
            <div className="flex gap-4">
              <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
              <span className="text-line">|</span>
              <Link to="/terms" className="hover:underline">Terms of Use</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
