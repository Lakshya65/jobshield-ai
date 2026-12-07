import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Loader2, X, type LucideIcon } from 'lucide-react'
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'dark'

/** Apple-style pill button. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon: Icon,
  children,
  className,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: LucideIcon }) {
  const styles: Record<Variant, string> = {
    primary: 'bg-brand-600 text-white hover:bg-brand-500 active:bg-brand-700',
    dark: 'bg-fg text-white hover:bg-black',
    secondary: 'bg-fill text-fg hover:bg-[#e1e1e6]',
    outline: 'bg-transparent text-brand-700 ring-1 ring-inset ring-brand-600 hover:bg-brand-600 hover:text-white',
    ghost: 'bg-transparent text-brand-700 hover:bg-brand-600/[0.07]',
    danger: 'bg-transparent text-[#d70015] ring-1 ring-inset ring-[#d70015]/40 hover:bg-[#d70015]/[0.06]',
  }
  const sizes = { sm: 'h-8 px-3.5 text-[13px] gap-1.5', md: 'h-10 px-5 text-[14px] gap-2', lg: 'h-12 px-6 text-[17px] gap-2' }
  return (
    <motion.button
      whileTap={{ scale: disabled || loading ? 1 : 0.97 }}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-normal tracking-[-0.01em] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40',
        styles[variant],
        sizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...(rest as object)}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} strokeWidth={2} /> : null}
      {children}
    </motion.button>
  )
}

/** Apple's "Learn more >" style text link. */
export function ArrowLink({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn('group inline-flex items-center gap-0.5 text-brand-700 hover:underline', className)}>
      {children}
      <ChevronRight className="h-[1em] w-[1em] transition-transform group-hover:translate-x-0.5" strokeWidth={2.2} />
    </button>
  )
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <img src="/shield.svg" alt="" className="h-7 w-7" />
      {!compact && <span className="font-display text-[19px] font-semibold tracking-[-0.02em] text-fg">JobShield AI</span>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[32px] font-semibold leading-[1.1] sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[17px] leading-[1.47] text-fg2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, message, action }: { icon: LucideIcon; title: string; message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <Icon className="mb-4 h-10 w-10 text-fg3" strokeWidth={1.4} />
      <h3 className="text-[19px] font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-[15px] text-fg2">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-10 text-center">
      <p className="text-[15px] text-[#d70015]">{message}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function Modal({ open, onClose, title, children, width = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: string }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    if (open) window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cn('relative max-h-[90vh] w-full overflow-y-auto rounded-[22px] bg-white p-7 shadow-pop', width)}
            initial={{ y: 16, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 16, scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 380 }}
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-[21px] font-semibold">{title}</h3>
              <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full bg-fill text-fg2 transition hover:bg-[#e1e1e6] hover:text-fg" aria-label="Close">
                <X className="h-4 w-4" strokeWidth={2.4} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const TONES = {
  brand: 'text-brand-600',
  green: 'text-[#248a3d]',
  amber: 'text-[#c93400]',
  red: 'text-[#d70015]',
  cyan: 'text-[#5856d6]',
}

export function StatCard({ label, value, icon: Icon, tone = 'brand', hint, delay = 0 }: { label: string; value: ReactNode; icon: LucideIcon; tone?: keyof typeof TONES; hint?: string; delay?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, ease: [0.28, 0.11, 0.32, 1], duration: 0.6 }} className="card card-hover p-5">
      <Icon className={cn('h-6 w-6', TONES[tone])} strokeWidth={1.8} />
      <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-fg">{value}</p>
      <p className="mt-1.5 text-[13px] font-medium text-fg2">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-fg3">{hint}</p>}
    </motion.div>
  )
}

export function Field({ label, error, children, hint }: { label: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1.5 block text-xs text-[#d70015]">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-fg3">{hint}</span> : null}
    </label>
  )
}

/** iOS-style switch. */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-3 text-left text-[15px] text-fg">
      <span className={cn('relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-300', checked ? 'bg-[#34c759]' : 'bg-[#e9e9ea]')}>
        <span className={cn('absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,.15),0_3px_1px_rgba(0,0,0,.06)] transition-all duration-300', checked ? 'left-[22px]' : 'left-[2px]')} />
      </span>
      {label}
    </button>
  )
}

export function Banner({ tone = 'info', children, icon: Icon }: { tone?: 'info' | 'warn' | 'danger' | 'success'; children: ReactNode; icon?: LucideIcon }) {
  const t = {
    info: 'bg-brand-50 text-fg [&_svg]:text-brand-600',
    warn: 'bg-[#fff8e6] text-fg [&_svg]:text-[#c93400]',
    danger: 'bg-[#fff0ef] text-fg [&_svg]:text-[#d70015]',
    success: 'bg-[#eefaf1] text-fg [&_svg]:text-[#248a3d]',
  }
  return (
    <div className={cn('flex items-start gap-3 rounded-[14px] px-4 py-3.5 text-[14px] leading-[1.45]', t[tone])}>
      {Icon && <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0" />}
      <div>{children}</div>
    </div>
  )
}
