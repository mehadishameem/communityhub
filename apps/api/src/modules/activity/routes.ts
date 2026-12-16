import { Router, type Request } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, permit, requireAuth } from '../../middleware/auth.js'
import { can } from '../../lib/permissions.js'
import { forbidden, notFound } from '../../lib/errors.js'
import { Activity, ActivityChain, type ActivityDoc } from '../../models/Activity.js'
import { csvCell, type Group } from './format.js'
import { recordActivity, verifyChain, withActivity } from './record.js'
import { canUndo, undoActivity, undoneIds } from './undo.js'

const GROUPS = ['logins', 'team', 'money', 'members', 'settings', 'content', 'data', 'other'] as const

const listQuery = z.object({
  actor: z.string().refine(Types.ObjectId.isValid, 'invalid id').optional(),
  group: z.enum(GROUPS).optional(),
  action: z.string().max(60).optional(),
  entityType: z.string().max(40).optional(),
  entityId: z.string().refine(Types.ObjectId.isValid, 'invalid id').optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Which groups this person may see. Owner/admin: everything. Treasurer: money only.
 * Members have no access here (they see their own logins at /auth/logins).
 */
function visibleGroups(req: Request): readonly Group[] {
  const role = req.auth!.role
  if (can(role, 'activity.view')) return GROUPS
  if (can(role, 'activity.viewMoney')) return ['money']
  throw forbidden()
}

function buildFilter(req: Request, q: z.infer<typeof listQuery>) {
  const allowed = visibleGroups(req)
  if (q.group && !allowed.includes(q.group)) throw forbidden()
  const filter: Record<string, unknown> = { communityId: req.community!._id, group: q.group ?? { $in: allowed } }
  if (q.actor) filter['actor.userId'] = new Types.ObjectId(q.actor)
  if (q.action) filter.action = q.action
  if (q.entityType) filter['entity.type'] = q.entityType
  if (q.entityId) filter['entity.id'] = new Types.ObjectId(q.entityId)
  if (q.from || q.to) filter.at = { ...(q.from ? { $gte: q.from } : {}), ...(q.to ? { $lte: q.to } : {}) }
  if (q.q) {
    const re = new RegExp(escapeRegex(q.q), 'i')
    filter.$or = [{ 'actor.name': re }, { 'entity.label': re }, { reason: re }, { action: re }, { 'meta.login': re }, { 'changes.before': re }, { 'changes.after': re }]
  }
  return filter
}

/** What the list shows; the full before/after is only in the detail view. */
const summary = (a: ActivityDoc) => ({
  id: String(a._id),
  at: a.at,
  action: a.action,
  group: a.group,
  actor: a.actor?.userId ? { userId: String(a.actor.userId), name: a.actor.name, role: a.actor.role } : a.actor?.name ? { name: a.actor.name } : null,
  entity: a.entity?.type ? { type: a.entity.type, id: a.entity.id ? String(a.entity.id) : undefined, label: a.entity.label } : null,
  changes: a.changes ?? [],
  reason: a.reason,
  meta: a.meta,
  device: a.context?.device,
  ip: a.context?.ip,
  seq: a.seq,
})

/** For the creator: which records have an Undo button ('available') or were undone already ('done'). */
async function withUndo(req: Request, items: ActivityDoc[]) {
  const rows = items.map(summary)
  if (req.auth!.role !== 'owner') return rows
  const done = await undoneIds(req.community!._id, items.filter(canUndo).map((a) => a._id))
  return rows.map((row, i) => (canUndo(items[i]!) ? { ...row, undo: done.has(row.id) ? 'done' : 'available' } : row))
}

export function activityRouter(jwtSecret: string) {
  const r = Router()
  const base = '/communities/:slug/activity'
  const auth = [resolveCommunity, requireAuth(jwtSecret)]

  // ---- The timeline, with filters and search ----
  r.get(base, ...auth, async (req, res) => {
    const q = listQuery.parse(req.query)
    const filter = buildFilter(req, q)
    const [items, total] = await Promise.all([
      Activity.find(filter).sort({ at: -1, _id: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean<ActivityDoc[]>(),
      Activity.countDocuments(filter),
    ])
    res.json({ items: await withUndo(req, items), page: q.page, limit: q.limit, total })
  })

  // ---- Undo one change: the creator only ----
  r.post(`${base}/:id/undo`, ...auth, async (req, res, next) => {
    if (req.auth!.role !== 'owner') throw forbidden('Only the creator can undo a change')
    if (!Types.ObjectId.isValid(String(req.params.id))) return next(notFound())
    await undoActivity(req, String(req.params.id))
    res.json({ ok: true })
  })

  // ---- Download as CSV (the download itself is recorded) ----
  r.get(`${base}/export.csv`, ...auth, async (req, res) => {
    const q = listQuery.parse({ ...req.query, page: 1, limit: 100 })
    const filter = buildFilter(req, q)
    const rows = await Activity.find(filter).sort({ at: -1 }).limit(10_000).lean<ActivityDoc[]>()
    await recordActivity(req, {
      communityId: req.community!._id,
      action: 'data.activity_exported',
      actor: actorOf(req),
      meta: { rows: rows.length, filter: { group: q.group, actor: q.actor, from: q.from, to: q.to, q: q.q } },
    })
    const header = ['Time (Asia/Dhaka)', 'Who', 'Role', 'Action', 'Item', 'Changes', 'Reason', 'Device', 'IP']
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'medium' })
    const lines = rows.map((a) =>
      [
        fmt.format(a.at),
        a.actor?.name ?? '',
        a.actor?.role ?? '',
        a.action,
        [a.entity?.type, a.entity?.label].filter(Boolean).join(': '),
        (a.changes ?? []).map((c) => `${c.field}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`).join('; '),
        a.reason ?? '',
        a.context?.device ?? '',
        a.context?.ip ?? '',
      ]
        .map(csvCell)
        .join(','),
    )
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="activity-${req.community!.slug}-${new Date().toISOString().slice(0, 10)}.csv"`)
    // The BOM makes Excel read Bangla correctly.
    res.send('﻿' + [header.map(csvCell).join(','), ...lines].join('\r\n'))
  })

  // ---- Is the log intact? (owner and admins) ----
  // ---- Clearing the whole history: the creator only ----
  // Records can't be changed or deleted one by one. The creator can wipe them all at once; the
  // chain then starts again with one record saying who cleared it, when, and how many were removed.
  r.post(`${base}/clear`, ...auth, async (req, res) => {
    if (req.auth!.role !== 'owner') throw forbidden('Only the creator can clear the change history')
    z.object({ confirm: z.literal(true) }).parse(req.body)
    const communityId = req.community!._id
    const removed = await withActivity(req, async (session) => {
      // Straight to the collection: the model itself refuses deletes on purpose.
      const { deletedCount } = await Activity.collection.deleteMany({ communityId }, { session })
      await ActivityChain.collection.deleteOne({ _id: communityId }, { session })
      return {
        result: deletedCount,
        activity: { communityId, action: 'data.activity_cleared', actor: actorOf(req), meta: { removed: deletedCount } },
      }
    })
    res.json({ ok: true, removed })
  })

  r.get(`${base}/integrity`, ...auth, permit('activity.view'), async (req, res) => {
    res.json(await verifyChain(req.community!._id))
  })

  // ---- One item's whole history ----
  r.get(`${base}/entity/:type/:id`, ...auth, async (req, res, next) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) return next(notFound())
    const filter = { communityId: req.community!._id, group: { $in: visibleGroups(req) }, 'entity.type': String(req.params.type), 'entity.id': new Types.ObjectId(String(req.params.id)) }
    const items = await Activity.find(filter).sort({ at: -1 }).limit(500).lean<ActivityDoc[]>()
    res.json({ items: await withUndo(req, items) })
  })

  // ---- One record in full, with before and after ----
  r.get(`${base}/:id`, ...auth, async (req, res, next) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) return next(notFound())
    const a = await Activity.findOne({ communityId: req.community!._id, _id: req.params.id, group: { $in: visibleGroups(req) } }).lean<ActivityDoc>()
    if (!a) return next(notFound('Record not found'))
    const [row] = await withUndo(req, [a])
    res.json({ ...row, before: a.before, after: a.after, requestId: a.context?.requestId, hash: a.hash, prevHash: a.prevHash })
  })

  return r
}
