import { motion } from 'framer-motion'
import { ArrowLeft, KeyRound, Mail } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Banner, Button, Field, Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api, errorMessage } from '../lib/api'

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-black/[0.06] bg-[rgba(251,251,253,0.8)] backdrop-blur-2xl">
        <div className="mx-auto flex h-12 max-w-[1024px] items-center px-5">
          <Link to="/"><Logo /></Link>
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pb-16 pt-14 sm:pt-20">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.28, 0.11, 0.32, 1] }} className="w-full max-w-[400px]">
          <div className="text-center">
            <img src="/shield.svg" alt="" className="mx-auto h-14 w-14" />
            <h1 className="mt-5 text-[32px] font-semibold leading-tight">{title}</h1>
            <p className="mt-2 text-[17px] text-fg2">{subtitle}</p>
          </div>
          <div className="mt-9">{children}</div>
          {footer && <div className="mt-8 text-center text-[14px] text-fg2">{footer}</div>}
        </motion.div>
      </main>
      <footer className="bg-canvas py-5 text-center text-[12px] text-fg3">
        Risk scores are model-generated assessments, not guarantees. ·{' '}
        <Link to="/privacy" className="hover:underline">Privacy Policy</Link> · <Link to="/terms" className="hover:underline">Terms of Use</Link>
      </footer>
    </div>
  )
}

declare global {
  interface Window {
    google?: { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } }
  }
}

function GoogleButton({ next }: { next: string }) {
  const [cfg, setCfg] = useState<{ google_enabled: boolean; google_client_id: string | null } | null>(null)
  const { loginWithToken } = useAuth()
  const navigate = useNavigate()
  useEffect(() => {
    api.get('/api/auth/config').then((r) => setCfg(r.data)).catch(() => setCfg(null))
  }, [])
  useEffect(() => {
    if (!cfg?.google_enabled || !cfg.google_client_id) return
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => {
      window.google?.accounts.id.initialize({
        client_id: cfg.google_client_id,
        callback: async (resp: { credential: string }) => {
          try {
            const { data } = await api.post('/api/auth/google', { credential: resp.credential })
            loginWithToken(data.access_token, data.user)
            navigate(next)
          } catch (e) {
            toast.error(errorMessage(e, 'Google sign-in failed'))
          }
        },
      })
      const el = document.getElementById('google-btn')
      if (el) window.google?.accounts.id.renderButton(el, { theme: 'outline', size: 'large', width: 380, shape: 'pill' })
    }
    document.body.appendChild(s)
    return () => {
      s.remove()
    }
  }, [cfg, loginWithToken, navigate, next])
  if (!cfg?.google_enabled) return null
  return (
    <>
      <div className="my-6 flex items-center gap-3 text-xs text-fg3">
        <span className="h-px flex-1 bg-black/[0.06]" /> OR <span className="h-px flex-1 bg-black/[0.06]" />
      </div>
      <div id="google-btn" className="flex justify-center" />
    </>
  )
}

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') || '/dashboard'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const u = await login(email, password)
      toast.success(`Welcome back, ${u.full_name.split(' ')[0]}`)
      navigate(next)
    } catch (err) {
      toast.error(errorMessage(err, 'Sign-in failed'))
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your JobShield AI account." footer={<>New here? <Link to={`/register?next=${encodeURIComponent(next)}`} className="text-brand-700 hover:underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] text-brand-700 hover:underline">Forgot password?</Link>
        </div>
        <Button type="submit" className="w-full" size="lg" variant="primary" loading={loading}>Sign in</Button>
      </form>
      <GoogleButton next={next} />
      <div className="mt-6" />
      <Banner tone="info">
        <span className="text-xs">Demo account: <code className="tabular-nums">demo@jobshield.ai</code> / <code className="tabular-nums">Demo@12345</code> (when demo seeding is enabled).</span>
      </Banner>
    </AuthShell>
  )
}

export function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') || '/dashboard'
  const [f, setF] = useState({ full_name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (f.full_name.trim().length < 2) errs.full_name = 'Enter your name'
    if (f.password.length < 8 || !/\d/.test(f.password) || !/[a-z]/i.test(f.password)) errs.password = 'At least 8 characters with a letter and a number'
    if (f.password !== f.confirm) errs.confirm = 'Passwords do not match'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setLoading(true)
    try {
      await register(f.full_name, f.email, f.password)
      toast.success('Account created')
      navigate(next)
    } catch (err) {
      toast.error(errorMessage(err, 'Registration failed'))
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell title="Create your account" subtitle="Start checking jobs and internships for scams." footer={<>Already have an account? <Link to="/login" className="text-brand-700 hover:underline">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name" error={errors.full_name}>
          <input className="input" required value={f.full_name} onChange={set('full_name')} autoComplete="name" />
        </Field>
        <Field label="Email">
          <input className="input" type="email" required value={f.email} onChange={set('email')} autoComplete="email" />
        </Field>
        <Field label="Password" error={errors.password} hint="8+ characters, including a letter and a number">
          <input className="input" type="password" required value={f.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" error={errors.confirm}>
          <input className="input" type="password" required value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />
        </Field>
        <Button type="submit" className="w-full" size="lg" variant="primary" loading={loading}>Create account</Button>
        <p className="text-center text-xs text-fg3">
          By continuing you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      </form>
      <GoogleButton next={next} />
    </AuthShell>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState<{ message: string; dev_reset_link?: string } | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { data } = await api.post('/api/auth/forgot-password', { email })
      setSent(data)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a secure link valid for 30 minutes." footer={<Link to="/login" className="inline-flex items-center gap-1 text-brand-700"><ArrowLeft className="h-4 w-4" /> Back to sign in</Link>}>
      {sent ? (
        <div className="space-y-4">
          <Banner tone="success" icon={Mail}>{sent.message}</Banner>
          {sent.dev_reset_link && (
            <Banner tone="warn">
              <span className="text-xs">
                Development mode (no SMTP configured):{' '}
                <a className="break-all tabular-nums underline" href={sent.dev_reset_link.replace(/^https?:\/\/[^/]+/, '')}>open reset link</a>
              </span>
            </Banner>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email">
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" size="lg" variant="primary" loading={loading} icon={Mail}>Send reset link</Button>
        </form>
      )}
    </AuthShell>
  )
}

export function ResetPassword() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') ?? ''
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pw !== confirm) return toast.error('Passwords do not match')
    setLoading(true)
    try {
      const { data } = await api.post('/api/auth/reset-password', { token, new_password: pw })
      toast.success(data.message)
      navigate('/login')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell title="Choose a new password" subtitle="Use at least 8 characters.">
      {!token ? (
        <Banner tone="danger">This reset link is missing its token. Request a new one.</Banner>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password">
            <input className="input" type="password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field label="Confirm password">
            <input className="input" type="password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" size="lg" variant="primary" loading={loading} icon={KeyRound}>Update password</Button>
        </form>
      )}
    </AuthShell>
  )
}
