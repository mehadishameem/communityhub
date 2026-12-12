import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { X } from 'lucide-react'
import { cn } from '../lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }>(
  ({ variant = 'primary', size = 'md', className, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'sm' && 'px-3 py-1.5 text-sm',
        size === 'md' && 'px-4 py-2.5 text-sm',
        size === 'lg' && 'px-6 py-3 text-base',
        variant === 'primary' && 'bg-brand text-white hover:bg-brand-ink',
        variant === 'accent' && 'bg-accent text-white hover:brightness-95',
        variant === 'secondary' && 'bg-white text-ink ring-1 ring-line hover:bg-paper',
        variant === 'ghost' && 'text-muted hover:bg-paper-2',
        variant === 'danger' && 'bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50',
        className,
      )}
      {...props}
    />
  ),
)
Button.displayName = 'Button'

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn('rounded-xl border border-line bg-white p-5', className)}>{children}</div>
)

/** A numbered chapter heading for long story pages. */
export const Chapter = ({ n, title, kicker, light }: { n: string; title: string; kicker?: string; light?: boolean }) => (
  <div className="mb-10">
    <div className={cn('flex items-center gap-3 text-sm font-medium', light ? 'text-white/70' : 'text-accent')}>
      <span className="font-display tabular-nums">{n}</span>
      <span className={cn('stitch w-10', light ? 'text-white/50' : 'text-accent/60')} />
      {kicker && <span>{kicker}</span>}
    </div>
    <h2 className={cn('mt-3 max-w-3xl font-display text-3xl font-semibold leading-tight sm:text-4xl', light ? 'text-white' : 'text-ink')}>{title}</h2>
  </div>
)

export const SectionTitle = ({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">{title}</h1>
      {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
    </div>
    {action}
  </div>
)

const badgeTone = {
  green: 'bg-brand-soft text-brand-ink ring-brand/25',
  red: 'bg-accent-soft text-accent ring-accent/30',
  amber: 'bg-amber-50 text-amber-800 ring-amber-300/60',
  slate: 'bg-paper-2 text-muted ring-line',
  brand: 'bg-brand-soft text-brand-ink ring-brand/20',
}
export const Badge = ({ tone = 'slate', children }: { tone?: keyof typeof badgeTone; children: ReactNode }) => (
  <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1', badgeTone[tone])}>{children}</span>
)

export const Stat = ({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'bad' }) => (
  <Card className="p-4">
    <p className="text-sm text-muted">{label}</p>
    <p className={cn('mt-1 font-display text-2xl font-semibold tabular-nums', tone === 'bad' ? 'text-accent' : tone === 'good' ? 'text-brand' : 'text-ink')}>
      {value}
    </p>
    {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
  </Card>
)

export const Field = ({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
    {children}
    {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    {error && <span className="mt-1 block text-xs text-accent">{error}</span>}
  </label>
)

const inputCls = 'w-full rounded-lg border-0 bg-white px-3 py-2.5 text-[15px] ring-1 ring-line placeholder:text-muted/60 focus:ring-2 focus:ring-brand focus:outline-none'
export const Input = (props: InputHTMLAttributes<HTMLInputElement>) => <input {...props} className={cn(inputCls, props.className)} />
export const Textarea = (props: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...props} className={cn(inputCls, props.className)} />
export const Select = (props: SelectHTMLAttributes<HTMLSelectElement>) => <select {...props} className={cn(inputCls, 'pr-8', props.className)} />

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:max-w-lg sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-muted hover:bg-paper-2">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const Loading = ({ label = '…' }: { label?: string }) => (
  <div className="flex items-center justify-center py-16 text-sm text-muted" role="status">
    <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
    {label}
  </div>
)

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl border-2 border-dashed border-line p-10 text-center text-sm text-muted">{children}</div>
)

export const Progress = ({ value }: { value: number }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-paper-2" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
    <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, value)}%` }} />
  </div>
)

export function Toast({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm text-white shadow-lg sm:bottom-8">
      {message}
    </div>
  )
}
