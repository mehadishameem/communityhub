import i18n from '../i18n'

const loc = () => (i18n.language === 'bn' ? 'bn-BD' : 'en-GB')

/** Amounts are stored in poisha; show whole Taka with a ৳ sign. */
export const money = (poisha: number) =>
  (poisha < 0 ? '-' : '') + '৳' + new Intl.NumberFormat(loc(), { maximumFractionDigits: 0 }).format(Math.abs(Math.round(poisha / 100)))

export const num = (n: number) => new Intl.NumberFormat(loc()).format(n)

export const monthName = (m: number, style: 'long' | 'short' = 'long') =>
  new Intl.DateTimeFormat(loc(), { month: style }).format(new Date(2026, m - 1, 1))

export const date = (iso: string) =>
  new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))

export const toPoisha = (taka: string | number) => Math.round(Number(taka) * 100)

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

/** A year in the current language's digits, without a thousands separator. */
export const yearStr = (y: number) => new Intl.NumberFormat(loc(), { useGrouping: false }).format(y)
