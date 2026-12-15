import { Router } from 'express'
import { z } from 'zod'
import { Types, type ClientSession } from 'mongoose'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, permit } from '../../middleware/auth.js'
import { badRequest, forbidden, notFound } from '../../lib/errors.js'
import { normalisePhone } from '../../lib/identity.js'
import { todayBD } from '../../lib/dates.js'
import { toClient } from '../../lib/clientJson.js'
import { Member, Due, type MemberDoc } from '../../models/Member.js'
import type { CommunityDoc } from '../../models/Community.js'
import { Payment, Donation, Pledge } from '../../models/Money.js'
import { BloodDonor } from '../../models/Blood.js'
import { Membership } from '../../models/Membership.js'
import { Session } from '../../models/Session.js'
import { withActivity } from '../activity/record.js'
import { allowed, isStaff, optionalAuth, ownMemberId, publicFormLimit, visibleTo } from './access.js'
import { ensureCurrentDues, pruneUnpaidDues } from './ledger.js'

const id = z.string().refine(Types.ObjectId.isValid, 'invalid id')
const phone = z
  .string()
  .trim()
  .max(60)
  .transform((v, ctx) => {
    if (!v) return ''
    const p = normalisePhone(v)
    if (!p) ctx.addIssue({ code: 'custom', message: 'Enter an 11-digit mobile number' })
    return p ?? ''
  })

const memberFields = {
  name: z.string().trim().min(1, 'Name is required').max(100),
  phone: phone.optional(),
  village: z.string().trim().max(100).optional(),
  bloodGroup: z.enum(['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  type: z.enum(['permanent', 'supporter']).optional(),
}
const createBody = z.object({ ...memberFields, status: z.enum(['active', 'pending']).optional() })
const updateBody = z.object({
  ...memberFields,
  name: memberFields.name.optional(),
  status: z.enum(['active', 'inactive', 'pending']).optional(),
  /** First day monthly dues apply to this member. Set automatically when they become a paying member. */
  duesSince: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-04-01')]).optional(),
}).strict()

/** What visitors see about a member: no phone, no blood group. */
const publicMember = (m: MemberDoc) => ({ id: String(m._id), memberNo: m.memberNo, name: m.name, village: m.village, type: m.type, joinedAt: m.joinedAt, status: m.status })

/** Gives a newly active member the next number, like GCF-012. */
async function nextMemberNo(community: CommunityDoc, session?: ClientSession) {
  const prefix = (community.logoText || community.slug.slice(0, 3)).toUpperCase()
  const last = await Member.find({ communityId: community._id, memberNo: { $gt: '' } }).select('memberNo').session(session ?? null).lean<MemberDoc[]>()
  const max = last.reduce((n, m) => Math.max(n, Number(m.memberNo.split('-').pop()) || 0), 0)
  return `${prefix}-${String(max + 1).padStart(3, '0')}`
}

/** Retries once if two admins activate members at the same moment and get the same number. */
async function retryOnDuplicate<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn()
    } catch (err) {
      const e = err as { code?: number; errorLabels?: string[] }
      if (i >= 2 || (e.code !== 11000 && !e.errorLabels?.includes('TransientTransactionError'))) throw err
    }
  }
}

const label = (m: { name: string; memberNo?: string }) => (m.memberNo ? `${m.name} (${m.memberNo})` : m.name)

export function membersRouter(jwtSecret: string) {
  const r = Router()
  const base = '/communities/:slug'
  const auth = optionalAuth(jwtSecret)

  // Staff see everyone with phone numbers. Visitors (when contributions are public) and members
  // see active members' names only, for the "who has paid" grid; a member also sees their own record.
  r.get(`${base}/members`, resolveCommunity, auth, visibleTo('contributions'), async (req, res) => {
    const communityId = req.community!._id
    if (isStaff(req)) {
      const all = await Member.find({ communityId }).sort({ memberNo: 1, name: 1 }).lean<MemberDoc[]>()
      return res.json(all.map((m) => toClient(m as never)))
    }
    const list = await Member.find({ communityId, status: 'active' }).sort({ memberNo: 1 }).lean<MemberDoc[]>()
    const mine = ownMemberId(req)
    res.json(list.map((m) => (String(m._id) === mine ? toClient(m as never) : publicMember(m))))
  })

  // Admins add members directly. The public "join" form sends status "pending" and needs a phone.
  r.post(`${base}/members`, resolveCommunity, auth, publicFormLimit(5), async (req, res) => {
    const body = createBody.parse(req.body)
    const community = req.community!
    const byAdmin = allowed(req, 'members.manage')
    const status: 'active' | 'pending' = byAdmin && body.status !== 'pending' ? 'active' : 'pending'
    if (status === 'pending' && !body.phone) throw badRequest('Phone is required', { phone: 'required' })
    const member = await retryOnDuplicate(() =>
      withActivity(req, async (session) => {
        const doc = {
          communityId: community._id,
          name: body.name,
          phone: body.phone ?? '',
          village: body.village ?? '',
          bloodGroup: body.bloodGroup ?? '',
          type: body.type ?? 'permanent',
          joinedAt: todayBD(),
          status,
          memberNo: status === 'active' ? await nextMemberNo(community, session) : '',
        }
        const [created] = await Member.create([doc], { session })
        return {
          result: created!,
          activity: {
            communityId: community._id,
            action: status === 'active' ? 'member.created' : 'member.join_requested',
            actor: actorOf(req),
            entity: { type: 'member', id: created!._id, label: label(created!) },
            after: created!.toObject(),
          },
        }
      }),
    )
    if (member.status === 'active') await ensureCurrentDues(community, true)
    res.status(201).json(member.toJSON())
  })

  r.patch(`${base}/members/:id`, resolveCommunity, auth, permit('members.manage'), async (req, res) => {
    const memberId = id.parse(req.params.id)
    const body = updateBody.parse(req.body)
    const community = req.community!
    const updated = await retryOnDuplicate(() =>
      withActivity(req, async (session) => {
        const before = await Member.findOne({ communityId: community._id, _id: memberId }).session(session ?? null)
        if (!before) throw notFound('Member not found')
        const set: Record<string, unknown> = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
        const activating = before.status !== 'active' && body.status === 'active'
        if (activating && !before.memberNo) set.memberNo = await nextMemberNo(community, session)
        // Someone who starts paying now (supporter made permanent, or back from inactive) owes from this month,
        // not from the community's dues start. Months they were not paying are never added.
        const payingBefore = before.status === 'active' && before.type === 'permanent'
        const payingAfter = (body.status ?? before.status) === 'active' && (body.type ?? before.type) === 'permanent'
        if (body.duesSince === undefined && payingAfter && !payingBefore && before.status !== 'pending') set.duesSince = todayBD()
        const after = await Member.findOneAndUpdate({ communityId: community._id, _id: memberId }, { $set: set }, { new: true, session, runValidators: true })
        return {
          result: after!,
          activity: {
            communityId: community._id,
            action: activating && before.status === 'pending' ? 'member.approved' : body.status === 'inactive' ? 'member.deactivated' : 'member.updated',
            actor: actorOf(req),
            entity: { type: 'member', id: after!._id, label: label(after!) },
            before: before.toObject(),
            after: after!.toObject(),
          },
        }
      }),
    )
    if (body.duesSince) await pruneUnpaidDues(community._id, { memberId: updated._id, before: body.duesSince })
    if (updated.status === 'active') await ensureCurrentDues(community, true)
    res.json(updated.toJSON())
  })

  // Only the community's creator (owner) can delete a member for good. Their monthly dues and dues
  // payments go with them, so totals change. Gifts and pledges they made stay, under the name written
  // on them. A member login of theirs is closed. Other roles can still make a member inactive.
  // Anyone who can approve applications can also deny one (a pending application has no money attached).
  r.delete(`${base}/members/:id`, resolveCommunity, auth, permit('members.manage'), async (req, res) => {
    const memberId = id.parse(req.params.id)
    const communityId = req.community!._id
    const before = await Member.findOne({ communityId, _id: memberId }).lean<MemberDoc>()
    if (!before) throw notFound('Member not found')
    const denying = before.status === 'pending'
    if (!denying && req.auth!.role !== 'owner') throw forbidden('Only the creator can delete a member')
    const counts = await withActivity(req, async (session) => {
      const dues = await Due.deleteMany({ communityId, memberId: before._id }, { session })
      const payments = await Payment.deleteMany({ communityId, memberId: before._id }, { session })
      await Donation.updateMany({ communityId, memberId: before._id }, { $unset: { memberId: 1 } }, { session })
      await Pledge.updateMany({ communityId, memberId: before._id }, { $unset: { memberId: 1 } }, { session })
      await BloodDonor.updateMany({ communityId, memberId: before._id }, { $unset: { memberId: 1 } }, { session })
      const logins = await Membership.find({ communityId, memberId: before._id }).session(session ?? null).lean()
      for (const m of logins) {
        if (m.role === 'member') {
          await Membership.updateOne({ communityId, _id: m._id }, { $set: { status: 'removed', removedAt: new Date() }, $unset: { memberId: 1, inviteHash: 1, inviteExpiresAt: 1, invitePurpose: 1 } }, { session })
          await Session.updateMany({ userId: m.userId, communityId, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'removed' } }, { session })
        } else {
          await Membership.updateOne({ communityId, _id: m._id }, { $unset: { memberId: 1 } }, { session })
        }
      }
      await Member.deleteOne({ communityId, _id: before._id }, { session })
      const removed = { dues: dues.deletedCount, payments: payments.deletedCount }
      return {
        result: removed,
        activity: { communityId, action: denying ? 'member.join_denied' : 'member.deleted', actor: actorOf(req), entity: { type: 'member', id: before._id, label: label(before) }, before, meta: removed },
      }
    })
    res.json({ ok: true, ...counts })
  })

  const duesQuery = z.object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    memberId: id.optional(),
    status: z.enum(['due', 'paid', 'waived']).optional(),
  })

  r.get(`${base}/dues`, resolveCommunity, auth, visibleTo('contributions'), async (req, res) => {
    const q = duesQuery.parse(req.query)
    await ensureCurrentDues(req.community!)
    const filter: Record<string, unknown> = { communityId: req.community!._id }
    if (q.year) filter.year = q.year
    if (q.month) filter.month = q.month
    if (q.memberId) filter.memberId = new Types.ObjectId(q.memberId)
    if (q.status) filter.status = q.status
    const dues = await Due.find(filter).sort({ year: 1, month: 1 }).lean()
    // Waive and edit reasons are private: only staff and the member the month belongs to see them.
    const staff = isStaff(req)
    const mine = ownMemberId(req)
    res.json(dues.map((d) => {
      const out = toClient(d as never) as Record<string, unknown>
      if (!staff && String(d.memberId) !== mine) delete out.note
      return out
    }))
  })

  return r
}

