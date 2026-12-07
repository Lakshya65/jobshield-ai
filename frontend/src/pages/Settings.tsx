import { Bell, KeyRound, Save, Settings as SettingsIcon, SlidersHorizontal, User as UserIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Banner, Button, Field, PageHeader, Toggle } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { api, errorMessage } from '../lib/api'
import { RISK } from '../lib/utils'

export default function Settings() {
  const { user, setUser } = useAuth()
  const p = user?.profile
  const [f, setF] = useState({ full_name: '', headline: '', institution: '', location: '', phone: '' })
  const [alerts, setAlerts] = useState({ email_alerts: true, alert_threshold: 60 })
  const [th, setTh] = useState({ moderate: 30, high: 60, very_high: 80 })
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' })
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    setF({ full_name: user.full_name, headline: p?.headline ?? '', institution: p?.institution ?? '', location: p?.location ?? '', phone: p?.phone ?? '' })
    setAlerts({ email_alerts: p?.email_alerts ?? true, alert_threshold: p?.alert_threshold ?? 60 })
    if (p?.risk_thresholds) setTh(p.risk_thresholds)
  }, [user, p])

  const save = async (section: string, body: object) => {
    setSaving(section)
    try {
      const { data } = await api.patch('/api/auth/me', body)
      setUser(data)
      toast.success('Saved')
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSaving(null)
    }
  }

  const changePw = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.new_password !== pw.confirm) return toast.error('Passwords do not match')
    setSaving('pw')
    try {
      await api.post('/api/auth/change-password', { current_password: pw.current_password, new_password: pw.new_password })
      toast.success('Password changed')
      setPw({ current_password: '', new_password: '', confirm: '' })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  const thValid = 0 < th.moderate && th.moderate < th.high && th.high < th.very_high && th.very_high <= 100

  return (
    <>
      <PageHeader icon={SettingsIcon} title="Settings" subtitle="Manage your profile, alerts and how risk levels are classified." />
      <div className="grid gap-6 xl:grid-cols-2">
        <form className="card space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); save('profile', f) }}>
          <h3 className="flex items-center gap-2 text-base font-semibold"><UserIcon className="h-4 w-4 text-brand-700" /> Profile</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name"><input className="input" required minLength={2} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
            <Field label="Email"><input className="input" value={user?.email ?? ''} disabled /></Field>
            <Field label="Headline"><input className="input" value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} placeholder="Final-year CSE student" /></Field>
            <Field label="Institution"><input className="input" value={f.institution} onChange={(e) => setF({ ...f, institution: e.target.value })} /></Field>
            <Field label="Location"><input className="input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Field>
            <Field label="Phone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end"><Button type="submit" icon={Save} loading={saving === 'profile'}>Save profile</Button></div>
        </form>

        <div className="space-y-6">
          <div className="card space-y-4 p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold"><Bell className="h-4 w-4 text-brand-700" /> Alerts</h3>
            <Toggle checked={alerts.email_alerts} onChange={(v) => setAlerts({ ...alerts, email_alerts: v })} label="Email me high-risk alerts (when SMTP is configured)" />
            <Field label={`Alert when risk score ≥ ${alerts.alert_threshold}`}>
              <input type="range" min={10} max={95} step={5} value={alerts.alert_threshold} onChange={(e) => setAlerts({ ...alerts, alert_threshold: Number(e.target.value) })} className="w-full accent-brand-500" />
            </Field>
            <div className="flex justify-end"><Button icon={Save} loading={saving === 'alerts'} onClick={() => save('alerts', alerts)}>Save alerts</Button></div>
          </div>

          <div className="card space-y-4 p-6">
            <h3 className="flex items-center gap-2 text-base font-semibold"><SlidersHorizontal className="h-4 w-4 text-brand-700" /> Risk thresholds</h3>
            <p className="text-xs text-fg2">Choose where each risk level begins. These change how your future scans are labelled, not the underlying score.</p>
            <div className="grid grid-cols-3 gap-3">
              {(['moderate', 'high', 'very_high'] as const).map((k) => (
                <Field key={k} label={RISK[k].label}>
                  <input type="number" className="input tabular-nums" min={1} max={100} value={th[k]} onChange={(e) => setTh({ ...th, [k]: Number(e.target.value) })} />
                </Field>
              ))}
            </div>
            <div className="flex h-3 overflow-hidden rounded-full">
              <div style={{ width: `${th.moderate}%`, background: RISK.low.color }} />
              <div style={{ width: `${Math.max(0, th.high - th.moderate)}%`, background: RISK.moderate.color }} />
              <div style={{ width: `${Math.max(0, th.very_high - th.high)}%`, background: RISK.high.color }} />
              <div style={{ width: `${Math.max(0, 100 - th.very_high)}%`, background: RISK.very_high.color }} />
            </div>
            {!thValid && <Banner tone="danger">Thresholds must increase: 0 &lt; Moderate &lt; High &lt; Very High ≤ 100.</Banner>}
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setTh({ moderate: 30, high: 60, very_high: 80 })}>Reset defaults</Button>
              <Button icon={Save} disabled={!thValid} loading={saving === 'th'} onClick={() => save('th', { risk_thresholds: th })}>Save thresholds</Button>
            </div>
          </div>

          {user?.auth_provider === 'password' && (
            <form className="card space-y-4 p-6" onSubmit={changePw}>
              <h3 className="flex items-center gap-2 text-base font-semibold"><KeyRound className="h-4 w-4 text-brand-700" /> Change password</h3>
              <Field label="Current password"><input className="input" type="password" required value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New password"><input className="input" type="password" required minLength={8} value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
                <Field label="Confirm"><input className="input" type="password" required minLength={8} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
              </div>
              <div className="flex justify-end"><Button type="submit" loading={saving === 'pw'}>Update password</Button></div>
            </form>
          )}
        </div>
      </div>
    </>
  )
}
