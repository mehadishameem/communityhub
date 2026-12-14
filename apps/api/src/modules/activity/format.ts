import { createHmac } from 'node:crypto'

/** Fields never written to the activity log, wherever they appear. */
const SECRET_KEYS = /^(password|passwordHash|newPassword|currentPassword|refreshHash|prevRefreshHash|token|inviteToken|resetToken|accessToken|refreshToken|code|otp|secret|apiKey)$/i
/** Bookkeeping fields that are not interesting as "changes". */
const IGNORED_KEYS = new Set(['_id', '__v', 'createdAt', 'updatedAt', 'communityId'])

/** Plain JSON copy with ObjectIds/Dates as strings and every secret replaced by "[hidden]". */
export function redact(value: unknown): unknown {
  if (value === null || value === undefined) return value
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object' && value && '_bsontype' in value) return String(value)
  if (Array.isArray(value)) return value.map(redact)
  if (typeof value === 'object') {
    const src = typeof (value as { toObject?: () => unknown }).toObject === 'function' ? (value as { toObject: () => Record<string, unknown> }).toObject() : (value as Record<string, unknown>)
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(src)) out[k] = SECRET_KEYS.test(k) ? '[hidden]' : redact(v)
    return out
  }
  return value
}

/** { a: { b: 1 } } → { 'a.b': 1 }. Arrays are kept whole (a list change shows as one field). */
function flatten(obj: unknown, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (!prefix && IGNORED_KEYS.has(k)) continue
      const path = prefix ? `${prefix}.${k}` : k
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, path, out)
      else out[path] = v
    }
  } else if (prefix) out[prefix] = obj
  return out
}

export interface Change {
  field: string
  before: unknown
  after: unknown
}

/** Field-by-field differences between two versions of a record (already redacted). */
export function diff(before: unknown, after: unknown): Change[] {
  const a = flatten(redact(before) ?? {})
  const b = flatten(redact(after) ?? {})
  const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
  return fields
    .filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]))
    .map((f) => ({ field: f, before: a[f] ?? null, after: b[f] ?? null }))
}

/** JSON with keys sorted at every level, so the same record always hashes the same. */
export function canonical(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (v === undefined) return null
    if (v instanceof Date) return v.toISOString()
    if (v && typeof v === 'object' && '_bsontype' in v) return String(v)
    if (Array.isArray(v)) return v.map(norm)
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.keys(v as object)
          .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
          .sort()
          .map((k) => [k, norm((v as Record<string, unknown>)[k])]),
      )
    }
    return v
  }
  return JSON.stringify(norm(value))
}

export const chainHash = (secret: string, prevHash: string, body: unknown) => createHmac('sha256', secret).update(prevHash).update('\n').update(canonical(body)).digest('base64url')

export type Group = 'logins' | 'team' | 'money' | 'members' | 'settings' | 'content' | 'data' | 'other'

const GROUPS: [RegExp, Group][] = [
  [/^auth\./, 'logins'],
  [/^team\./, 'team'],
  [/^(payment|donation|pledge|expense|due)s?\./, 'money'],
  [/^(member|blood)\./, 'members'],
  [/^(settings|fund|campaign|community)\./, 'settings'],
  [/^(notice|content)\./, 'content'],
  [/^data\./, 'data'],
]
export const groupOf = (action: string): Group => GROUPS.find(([re]) => re.test(action))?.[1] ?? 'other'

/** One CSV cell: quoted, and protected against spreadsheet formula injection. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}
