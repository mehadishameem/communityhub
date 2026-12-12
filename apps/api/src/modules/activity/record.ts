import type { Request } from 'express'
import type { ClientSession, Types } from 'mongoose'
import { Activity, ActivityChain } from '../../models/Activity.js'
import { describeDevice } from '../../lib/identity.js'
import { chainHash, diff, groupOf, redact, type Change } from './format.js'
import { withTransaction } from '../../lib/tx.js'

const DAY = 24 * 60 * 60 * 1000
/** How long each kind of record is kept (backend plan 7.4). Not listed = kept forever. */
const RETENTION_DAYS: Record<string, number> = {
  'auth.login_failed': 90,
  'auth.reset_requested': 90,
  'auth.login': 365,
  'auth.logout': 365,
  'auth.refresh_reuse': 365,
  'auth.sessions_revoked': 365,
  'auth.session_revoked': 365,
}

let hashSecret: string | undefined
/** Called once at start-up with AUDIT_HASH_SECRET. */
export const configureActivity = (secret: string) => {
  hashSecret = secret
}
export const GENESIS = 'genesis'

export interface ActivityInput {
  communityId: Types.ObjectId
  action: string
  actor?: { userId?: Types.ObjectId; name?: string; role?: string }
  entity?: { type: string; id?: Types.ObjectId; label?: string }
  /** Give before and/or after, and the field-by-field changes are worked out. */
  before?: unknown
  after?: unknown
  changes?: Change[]
  reason?: string
  meta?: Record<string, unknown>
}

/** The fields that go into a record's hash (the "body"). */
export const hashedBody = (r: { communityId: unknown; seq?: unknown; at: unknown; actor?: unknown; action: unknown; group?: unknown; entity?: unknown; changes?: unknown; before?: unknown; after?: unknown; reason?: unknown; meta?: unknown; context?: unknown }) => ({
  communityId: r.communityId,
  seq: r.seq,
  at: r.at,
  actor: r.actor,
  action: r.action,
  group: r.group,
  entity: r.entity,
  changes: r.changes,
  before: r.before,
  after: r.after,
  reason: r.reason,
  meta: r.meta,
  context: r.context,
})

const MAX_TRIES = 20

/**
 * Writes one activity record. Pass the transaction `session` when the record belongs to a change,
 * so both are saved together or not at all.
 */
export async function recordActivity(req: Request, input: ActivityInput, session?: ClientSession) {
  const days = RETENTION_DAYS[input.action]
  const before = input.before === undefined ? undefined : redact(input.before)
  const after = input.after === undefined ? undefined : redact(input.after)
  const changes = input.changes ?? (input.before !== undefined || input.after !== undefined ? diff(input.before, input.after) : undefined)
  const base = {
    communityId: input.communityId,
    at: new Date(),
    actor: input.actor,
    action: input.action,
    group: groupOf(input.action),
    entity: input.entity,
    changes: changes ?? [],
    before,
    after,
    reason: input.reason?.trim() || undefined,
    meta: input.meta ? (redact(input.meta) as Record<string, unknown>) : undefined,
    context: { ip: req.ip, device: describeDevice(req.get('user-agent')), requestId: String(req.id ?? '') },
  }

  // Login records expire, so they stay outside the chain.
  if (days) {
    await Activity.create([{ ...base, expireAt: new Date(Date.now() + days * DAY) }], { session })
    return
  }

  if (!hashSecret) throw new Error('Activity log not configured (AUDIT_HASH_SECRET)')
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const head = await ActivityChain.findById(input.communityId).session(session ?? null).lean<{ seq: number; headHash: string }>()
    const seq = (head?.seq ?? 0) + 1
    const prevHash = head?.headHash ?? GENESIS
    const hash = chainHash(hashSecret, prevHash, hashedBody({ ...base, seq }))
    try {
      // Move the head forward only if nobody else did in the meantime.
      const moved = head
        ? await ActivityChain.updateOne({ _id: input.communityId, seq: head.seq }, { $set: { seq, headHash: hash } }, { session })
        : await ActivityChain.create([{ _id: input.communityId, seq, headHash: hash }], { session }).then(() => ({ modifiedCount: 1 }))
      if (moved.modifiedCount !== 1) continue
      await Activity.create([{ ...base, seq, prevHash, hash }], { session })
      return
    } catch (err) {
      // Duplicate key: another writer took this number first. Inside a transaction, let the
      // transaction retry as a whole.
      if (session || (err as { code?: number }).code !== 11000) throw err
    }
  }
  throw new Error('Could not write the activity record, please try again')
}

export interface IntegrityReport {
  ok: boolean
  checked: number
  lastSeq: number
  problem?: { seq: number; kind: 'missing' | 'changed' | 'broken_link' | 'head_mismatch'; message: string }
}

/** Walks a community's chain from the first record and reports the first problem, if any. */
export async function verifyChain(communityId: Types.ObjectId): Promise<IntegrityReport> {
  if (!hashSecret) throw new Error('Activity log not configured (AUDIT_HASH_SECRET)')
  const head = await ActivityChain.findById(communityId).lean<{ seq: number; headHash: string }>()
  let prev = GENESIS
  let expected = 1
  let checked = 0
  const filter: Record<string, unknown> = { communityId, seq: { $type: 'number' } }
  const cursor = Activity.find(filter).sort({ seq: 1 }).lean().cursor()
  for await (const r of cursor) {
    if (r.seq !== expected) return { ok: false, checked, lastSeq: expected - 1, problem: { seq: expected, kind: 'missing', message: `Record ${expected} is missing (deleted?)` } }
    if (r.prevHash !== prev) return { ok: false, checked, lastSeq: r.seq!, problem: { seq: r.seq!, kind: 'broken_link', message: `Record ${r.seq} does not follow record ${r.seq! - 1}` } }
    const h = chainHash(hashSecret, prev, hashedBody(r))
    if (h !== r.hash) return { ok: false, checked, lastSeq: r.seq!, problem: { seq: r.seq!, kind: 'changed', message: `Record ${r.seq} was changed after it was written` } }
    prev = r.hash!
    expected++
    checked++
  }
  const lastSeq = expected - 1
  if ((head?.seq ?? 0) !== lastSeq || (head && head.headHash !== prev)) {
    return { ok: false, checked, lastSeq, problem: { seq: lastSeq + 1, kind: 'head_mismatch', message: `The newest record(s) after ${lastSeq} are missing` } }
  }
  return { ok: true, checked, lastSeq }
}

/**
 * The pattern every change in steps 5 to 7 uses: make the change and write its activity record in
 * one transaction. If either fails, neither is saved.
 *
 *   const expense = await withActivity(req, async (session) => {
 *     const before = await Expense.findOne({...}).session(session)
 *     const after = await Expense.findOneAndUpdate({...}, {...}, { new: true, session })
 *     return { result: after, activity: { communityId, action: 'expense.update', before, after, ... } }
 *   })
 */
export async function withActivity<T>(req: Request, fn: (session: ClientSession | undefined) => Promise<{ result: T; activity: ActivityInput }>): Promise<T> {
  return withTransaction(async (session) => {
    const { result, activity } = await fn(session)
    await recordActivity(req, activity, session)
    return result
  })
}
