import { createContext, forwardRef, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../lib/cn'
import { kindOf, problemOf, customProblem, type CheckKind } from '../lib/validate'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'

/** busy: the change this button started is being saved. Shows a sliding band and blocks repeat taps. */
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; busy?: boolean }>(
  ({ variant = 'primary', size = 'md', className, busy, disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed',
        busy ? 'busy cursor-progress' : 'disabled:opacity-50',
        // At least 40px tall on phones, so small buttons are easy to tap.
        size === 'sm' && 'min-h-10 px-3 py-1.5 text-sm sm:min-h-0',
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

/** Lets an input inside a Field show its own "this is wrong" message under the field. */
const FieldReport = createContext<((m: string | null) => void) | null>(null)

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  const [own, setOwn] = useState<string | null>(null)
  const shown = error || own
  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
        <FieldReport.Provider value={setOwn}>{children}</FieldReport.Provider>
      </label>
      {hint && !shown && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {shown && <span role="alert" className="mt-1 block text-xs text-accent">{shown}</span>}
    </div>
  )
}

const inputCls = 'w-full rounded-lg border-0 bg-white px-3 py-2.5 text-[15px] ring-1 ring-line placeholder:text-muted/60 focus:ring-2 focus:ring-brand focus:outline-none'
const badCls = 'ring-2 ring-accent focus:ring-accent'

/**
 * Checks a field as the person types: required, phone (01XXXXXXXXX, Bangla digits fine), email,
 * numbers within min/max, dates within range. A wrong value blocks the form and says what is wrong
 * under the field, in the page's language. Nothing shows until the field is left or the form is sent.
 */
function useCheck<E extends HTMLInputElement | HTMLTextAreaElement>(kind: CheckKind, props: { value?: unknown; onBlur?: React.FocusEventHandler<E>; onChange?: React.ChangeEventHandler<E>; onInvalid?: React.FormEventHandler<E> }) {
  const { t } = useTranslation()
  const ref = useRef<E>(null)
  const report = useContext(FieldReport)
  const [touched, setTouched] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const recheck = (show: boolean) => {
    const el = ref.current
    if (!el) return
    el.setCustomValidity(customProblem(el, kind, t))
    const m = problemOf(el, kind, t)
    if (show) setMsg(m)
  }
  // Keeps the browser's own check in step with the value, so a wrong value can't be sent.
  useEffect(() => recheck(touched))
  useEffect(() => {
    report?.(msg)
  }, [msg, report])
  useEffect(() => () => report?.(null), [report])
  return {
    ref,
    msg,
    handlers: {
      onBlur: (e: React.FocusEvent<E>) => { setTouched(true); recheck(true); props.onBlur?.(e) },
      onChange: (e: React.ChangeEvent<E>) => { props.onChange?.(e) },
      onInvalid: (e: React.FormEvent<E>) => {
        e.preventDefault()
        setTouched(true)
        recheck(true)
        const first = e.currentTarget.form?.querySelector<HTMLElement>('input:invalid, textarea:invalid, select:invalid')
        if (first === e.currentTarget) first.focus()
        props.onInvalid?.(e)
      },
    },
    inField: !!report,
  }
}

/** check: which rule to use, when the input's type doesn't say it (for example a phone box that also takes landlines: "text"). */
export const Input = ({ check, ...props }: InputHTMLAttributes<HTMLInputElement> & { check?: CheckKind }) => {
  const c = useCheck<HTMLInputElement>(check ?? kindOf(props), props)
  const el = <input {...props} {...c.handlers} ref={c.ref} aria-invalid={c.msg ? true : undefined} className={cn(inputCls, props.className, c.msg && badCls)} />
  if (c.inField || !c.msg) return el
  return <>{el}<span role="alert" className="mt-1 block text-xs text-accent">{c.msg}</span></>
}
export const Textarea = (props: TextareaHTMLAttributes<HTMLTextAreaElement>) => {
  const c = useCheck<HTMLTextAreaElement>('text', props)
  const el = <textarea rows={3} {...props} {...c.handlers} ref={c.ref} aria-invalid={c.msg ? true : undefined} className={cn(inputCls, props.className, c.msg && badCls)} />
  if (c.inField || !c.msg) return el
  return <>{el}<span role="alert" className="mt-1 block text-xs text-accent">{c.msg}</span></>
}
/** A width given by the caller (w-28, w-32...) replaces the default full width. */
const sized = (className?: string) => (className && /(^|\s)w-\S+/.test(className) ? inputCls.replace('w-full ', '') : inputCls)
export const Select = (props: SelectHTMLAttributes<HTMLSelectElement>) => <select {...props} className={cn(sized(props.className), 'pr-8', props.className)} />

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  // While a pop-up is open the page behind it stays still (on phones it would otherwise scroll under your finger),
  // and the Escape key closes it.
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:max-w-lg sm:rounded-xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="-mr-1.5 rounded-full p-2.5 text-muted hover:bg-paper-2">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

const Bone = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-md bg-paper-2', className)} />

/** Skeleton placeholder shown while data loads. Shapes roughly match the page that will appear. */
export const Loading = ({ label = '…', variant = 'list' }: { label?: string; variant?: 'list' | 'stats' | 'page' | 'card' }) => (
  <div role="status" aria-busy="true" className={cn('space-y-4', variant === 'page' ? 'mx-auto max-w-6xl px-4 py-6' : 'py-2')}>
    <span className="sr-only">{label}</span>
    {variant === 'page' && (
      <div className="flex items-center gap-3 pb-2">
        <Bone className="h-10 w-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Bone className="h-4 w-48" />
          <Bone className="h-3 w-32" />
        </div>
      </div>
    )}
    {variant !== 'card' && (variant === 'stats' || variant === 'page') && (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 rounded-xl border border-line bg-white p-4">
            <Bone className="h-3 w-20" />
            <Bone className="h-6 w-24" />
          </div>
        ))}
      </div>
    )}
    {variant === 'card' ? (
      <div className="space-y-3 rounded-xl border border-line bg-white p-5">
        <Bone className="h-5 w-40" />
        <Bone className="h-3 w-full" />
        <Bone className="h-3 w-5/6" />
        <Bone className="h-9 w-32" />
      </div>
    ) : (
      <div className="divide-y divide-line rounded-xl border border-line bg-white">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <div className="flex-1 space-y-2">
              <Bone className={cn('h-4', i % 2 ? 'w-1/2' : 'w-2/3')} />
              <Bone className="h-3 w-1/3" />
            </div>
            <Bone className="h-5 w-16" />
          </div>
        ))}
      </div>
    )}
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
