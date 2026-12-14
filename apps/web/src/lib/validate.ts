import type { TFunction } from 'i18next'
/** Checks shared by every form, so the same mistake gets the same message everywhere. */

const BN_DIGITS = /[০-৯]/g
/** Bangla digits (০-৯) count the same as 0-9. */
export const asciiDigits = (v: string) => v.replace(BN_DIGITS, (c) => String(c.charCodeAt(0) - 0x09e6))

/** A Bangladesh mobile number: 01 then 3-9 then 8 more digits. +880 / 880 in front is fine. */
export function isPhone(v: string) {
  let d = asciiDigits(v).replace(/\D/g, '')
  if (d.startsWith('880')) d = d.slice(2)
  else if (d.startsWith('88')) d = d.slice(2)
  return /^01[3-9]\d{8}$/.test(d)
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

export type CheckKind = 'phone' | 'email' | 'login' | 'text'

type Field = HTMLInputElement | HTMLTextAreaElement
type T = TFunction

/** The rule the browser can't check by itself (phone, login, blank-but-spaces). Empty string when fine. */
export function customProblem(el: Field, kind: CheckKind, t: T) {
  const v = el.value
  if (el.disabled || el.readOnly) return ''
  if (el.required && !v.trim()) return t('valid.required')
  if (!v.trim()) return ''
  if (kind === 'phone' && !isPhone(v)) return t('valid.phone')
  if (kind === 'login' && !(v.includes('@') ? isEmail(v) : isPhone(v))) return t('valid.login')
  if (kind === 'email' && !isEmail(v)) return t('valid.email')
  return ''
}

/** The message to show under a field, or null when the value is fine. */
export function problemOf(el: Field, kind: CheckKind, t: T): string | null {
  const custom = customProblem(el, kind, t)
  if (custom) return custom
  const s = el.validity
  if (s.valid) return null
  if (s.valueMissing) return t('valid.required')
  if (s.badInput) return t('valid.number')
  if (s.typeMismatch) return el.type === 'email' ? t('valid.email') : t('valid.format')
  if (s.rangeUnderflow) return el.type === 'date' || el.type === 'month' ? t('valid.dateMin') : t('valid.min', { n: (el as HTMLInputElement).min })
  if (s.rangeOverflow) return el.type === 'date' || el.type === 'month' ? t('valid.dateMax') : t('valid.max', { n: (el as HTMLInputElement).max })
  if (s.stepMismatch) return t('valid.step')
  if (s.tooShort) return t('valid.minLength', { n: el.minLength })
  if (s.tooLong) return t('valid.maxLength', { n: el.maxLength })
  if (s.patternMismatch) return el.title || t('valid.format')
  return t('valid.format')
}

/** Which rule an input follows, from how it is set up. */
export function kindOf(p: { type?: string; inputMode?: string; autoComplete?: string }): CheckKind {
  if (p.type === 'tel' || p.inputMode === 'tel') return 'phone'
  if (p.type === 'email') return 'email'
  if (p.autoComplete === 'username') return 'login'
  return 'text'
}

/** Today's date in Bangladesh, as 2026-12-14. Used as the latest allowed date for things that already happened. */
export const todayBD = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
