/** Bangladeshi mobile numbers in one form: 01XXXXXXXXX (11 digits). */
export function normalisePhone(input: string): string | null {
  // Bangla digits (০-৯), as typed on a Bangla phone keyboard, count the same as 0-9.
  let d = input.replace(/[\u09E6-\u09EF]/g, (c) => String(c.charCodeAt(0) - 0x09e6)).replace(/\D/g, '')
  if (d.startsWith('880')) d = d.slice(2)
  else if (d.startsWith('88')) d = d.slice(2)
  return /^01[3-9]\d{8}$/.test(d) ? d : null
}

export const normaliseEmail = (input: string) => input.trim().toLowerCase()

/** A login name is either an email or a phone number. */
export function parseLogin(input: string): { email: string } | { phone: string } | null {
  const v = input.trim()
  if (v.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? { email: normaliseEmail(v) } : null
  const phone = normalisePhone(v)
  return phone ? { phone } : null
}

/** For logs: 017••••5678 / s•••@gmail.com */
export function maskLogin(input: string): string {
  const v = input.trim()
  if (v.includes('@')) {
    const [name, domain] = v.split('@')
    return `${name.slice(0, 1)}•••@${domain}`
  }
  const d = v.replace(/\D/g, '')
  return d.length >= 7 ? `${d.slice(0, 3)}••••${d.slice(-4)}` : '•••'
}

/** "Chrome on Android" from a User-Agent, good enough for a login list. */
export function describeDevice(ua: string | undefined): string {
  if (!ua) return 'Unknown device'
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'unknown system'
  return `${browser} on ${os}`
}
