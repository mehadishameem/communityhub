import { Router, type Request } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, permit, requireAuth } from '../../middleware/auth.js'
import { AppError, badRequest, forbidden, notFound } from '../../lib/errors.js'
import { normaliseEmail, normalisePhone } from '../../lib/identity.js'
import { hashPassword, verifyPassword, weakPassword } from '../../lib/password.js'
import { randomToken, sha256 } from '../../lib/tokens.js'
import { todayBD } from '../../lib/dates.js'
import { User, type UserDoc } from '../../models/User.js'
import { Membership, type MembershipDoc } from '../../models/Membership.js'
import { Session } from '../../models/Session.js'
import { recordActivity, withActivity } from '../activity/record.js'
import { sessionTools } from '../auth/routes.js'
import { publicFormLimit } from './access.js'

const INVITE_DAYS = 7
const RESET_HOURS = 24
const id = z.string().refine(Types.ObjectId.isValid, 'invalid id')

const inviteBody = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  phone: z.string().trim().max(60),
  email: z.union([z.literal(''), z.email().max(200)]).optional(),
  role: z.enum(['admin', 'treasurer'], { message: 'Choose admin or treasurer' }),
})

type Person = MembershipDoc & { user: UserDoc }

/** The website's TeamMember shape. The token is only included right after it is made. */
const teamMember = (m: Person, inviteToken?: string) => ({
  id: String(m._id),
  name: m.user.name,
  phone: m.user.phone ?? '',
  email: m.user.email || undefined,
  role: m.role,
  status: m.status === 'invited' ? 'invited' : 'active',
  memberId: m.memberId ? String(m.memberId) : undefined,
  invitedAt: m.invitedAt ? todayBD(m.invitedAt) : undefined,
  lastLoginAt: m.user.lastLoginAt ? todayBD(m.user.lastLoginAt) : undefined,
  inviteToken,
})

const invalidLink = () => new AppError(404, 'not_found', 'This invite link has expired or was already used')

export function teamRouter(opts: { jwtSecret: string; production: boolean }) {
  const r = Router()
  const base = '/communities/:slug'
  const auth = requireAuth(opts.jwtSecret)
  const { openSession, sessionReply } = sessionTools(opts)

  const load = async (req: Request, membershipId: string) => {
    const m = await Membership.findOne({ communityId: req.community!._id, _id: new Types.ObjectId(membershipId), status: { $ne: 'removed' }, role: { $ne: 'member' } }).lean<MembershipDoc>()
    if (!m) throw notFound('Not on the team')
    const user = await User.findById(m.userId).lean<UserDoc>()
    return { ...m, user: user! } as Person
  }

  /** Only the owner may act on admins; nobody acts on the owner here. */
  const mayManage = (req: Request, target: Person) => {
    if (target.role === 'owner') throw badRequest('The owner cannot be changed here')
    if (target.role === 'admin' && req.auth!.role !== 'owner') throw forbidden('Only the owner can change another admin')
    if (String(target.userId) === String(req.auth!.user._id)) throw badRequest('You cannot change your own access')
  }

  /** A new one-time link. Only its hash is stored. */
  const newLink = (purpose: 'invite' | 'reset') => {
    const token = randomToken()
    const ms = purpose === 'invite' ? INVITE_DAYS * 86_400_000 : RESET_HOURS * 3_600_000
    return { token, set: { inviteHash: sha256(token), inviteExpiresAt: new Date(Date.now() + ms), invitePurpose: purpose } }
  }

  r.get(`${base}/team`, resolveCommunity, auth, permit('team.manage'), async (req, res) => {
    const list = await Membership.find({ communityId: req.community!._id, status: { $in: ['active', 'invited'] }, role: { $ne: 'member' } }).lean<MembershipDoc[]>()
    const users = new Map((await User.find({ _id: { $in: list.map((m) => m.userId) } }).lean<UserDoc[]>()).map((u) => [String(u._id), u]))
    const order: Record<string, number> = { owner: 0, admin: 1, treasurer: 2 }
    res.json(
      list
        .map((m) => ({ ...m, user: users.get(String(m.userId))! }) as Person)
        .filter((m) => m.user)
        .sort((a, b) => order[a.role]! - order[b.role]! || a.user.name.localeCompare(b.user.name))
        .map((m) => teamMember(m)),
    )
  })

  // Invite someone. The website shows the link once, to send by WhatsApp. They set their own password.
  r.post(`${base}/team`, resolveCommunity, auth, permit('team.manage'), async (req, res) => {
    const body = inviteBody.parse(req.body)
    const phone = normalisePhone(body.phone)
    if (!phone) throw badRequest('Enter an 11-digit mobile number', { phone: 'invalid' })
    if (body.role === 'admin' && req.auth!.role !== 'owner') throw forbidden('Only the owner can add admins')
    const email = body.email ? normaliseEmail(body.email) : undefined
    const communityId = req.community!._id
    const { token, set } = newLink('invite')

    const person = await withActivity(req, async (session) => {
      let user = await User.findOne({ phone }).session(session ?? null).lean<UserDoc>()
      if (user) {
        const existing = await Membership.findOne({ communityId, userId: user._id }).session(session ?? null).lean<MembershipDoc>()
        if (existing && existing.status !== 'removed' && existing.role !== 'member') throw badRequest('This number is already on the team', { phone: 'taken' })
      } else {
        if (email && (await User.exists({ email }).session(session ?? null))) throw badRequest('This email belongs to another account', { email: 'taken' })
        ;[user] = (await User.create([{ name: body.name, phone, email }], { session })).map((u) => u.toObject() as UserDoc)
      }
      const membership = await Membership.findOneAndUpdate(
        { communityId, userId: user!._id },
        { $set: { role: body.role, status: 'invited', invitedBy: req.auth!.user._id, invitedAt: new Date(), ...set }, $unset: { removedAt: 1 } },
        { upsert: true, new: true, session },
      ).lean<MembershipDoc>()
      return {
        result: { ...membership!, user: user! } as Person,
        activity: {
          communityId,
          action: 'team.invited',
          actor: actorOf(req),
          entity: { type: 'membership', id: membership!._id, label: user!.name },
          after: { name: user!.name, phone, email, role: body.role, status: 'invited' },
          meta: { targetUserId: user!._id },
        },
      }
    })
    res.status(201).json(teamMember(person, token))
  })

  r.patch(`${base}/team/:id`, resolveCommunity, auth, permit('team.manage'), async (req, res) => {
    const target = await load(req, id.parse(req.params.id))
    mayManage(req, target)
    const { role } = z.object({ role: z.enum(['admin', 'treasurer'], { message: 'Choose admin or treasurer' }) }).parse(req.body)
    if (role === 'admin' && req.auth!.role !== 'owner') throw forbidden('Only the owner can make someone an admin')
    const communityId = req.community!._id
    await withActivity(req, async (session) => {
      await Membership.updateOne({ communityId, _id: target._id }, { $set: { role } }, { session })
      return {
        result: null,
        activity: { communityId, action: 'team.role_changed', actor: actorOf(req), entity: { type: 'membership', id: target._id, label: target.user.name }, before: { role: target.role }, after: { role }, meta: { targetUserId: target.userId } },
      }
    })
    res.json(teamMember({ ...target, role }))
  })

  r.post(`${base}/team/:id/resend`, resolveCommunity, auth, permit('team.manage'), async (req, res) => {
    const target = await load(req, id.parse(req.params.id))
    if (target.status !== 'invited') throw badRequest('This person already joined')
    mayManage(req, target)
    const { token, set } = newLink('invite')
    const communityId = req.community!._id
    await withActivity(req, async (session) => {
      await Membership.updateOne({ communityId, _id: target._id }, { $set: { ...set, invitedAt: new Date() } }, { session })
      return { result: null, activity: { communityId, action: 'team.invite_resent', actor: actorOf(req), entity: { type: 'membership', id: target._id, label: target.user.name }, meta: { targetUserId: target.userId } } }
    })
    res.json(teamMember({ ...target, invitedAt: new Date() }, token))
  })

  // A one-time link to set a new password, for someone who forgot theirs. Valid for 24 hours.
  r.post(`${base}/team/:id/reset-link`, resolveCommunity, auth, permit('team.manage'), async (req, res) => {
    const target = await load(req, id.parse(req.params.id))
    if (target.status !== 'active') throw badRequest('This person has not joined yet. Send the invite again instead.')
    mayManage(req, target)
    const { token, set } = newLink('reset')
    const communityId = req.community!._id
    await withActivity(req, async (session) => {
      await Membership.updateOne({ communityId, _id: target._id }, { $set: set }, { session })
      return { result: null, activity: { communityId, action: 'team.reset_link_created', actor: actorOf(req), entity: { type: 'membership', id: target._id, label: target.user.name }, meta: { targetUserId: target.userId } } }
    })
    res.json(teamMember(target, token))
  })

  // Removing someone logs them out of this community at once.
  r.delete(`${base}/team/:id`, resolveCommunity, auth, permit('team.manage'), async (req, res) => {
    const target = await load(req, id.parse(req.params.id))
    mayManage(req, target)
    const reason = z.string().trim().max(300).optional().parse(req.body?.reason)
    const communityId = req.community!._id
    await withActivity(req, async (session) => {
      await Membership.updateOne({ communityId, _id: target._id }, { $set: { status: 'removed', removedAt: new Date() }, $unset: { inviteHash: 1, inviteExpiresAt: 1, invitePurpose: 1 } }, { session })
      await Session.updateMany({ userId: target.userId, communityId, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'removed_from_team' } }, { session })
      return {
        result: null,
        activity: { communityId, action: 'team.removed', actor: actorOf(req), entity: { type: 'membership', id: target._id, label: target.user.name }, before: { role: target.role, status: target.status }, after: { status: 'removed' }, reason, meta: { targetUserId: target.userId } },
      }
    })
    res.json({ ok: true })
  })

  // ---------------- The link's own page ----------------

  const byToken = async (req: Request) => {
    const token = z.string().min(20).max(100).safeParse(req.params.token)
    if (!token.success) throw invalidLink()
    const m = await Membership.findOne({ communityId: req.community!._id, inviteHash: sha256(token.data), inviteExpiresAt: { $gt: new Date() }, status: { $in: ['invited', 'active'] } }).lean<MembershipDoc>()
    if (!m) throw invalidLink()
    const user = await User.findById(m.userId).select('+passwordHash').lean<UserDoc & { passwordHash?: string }>()
    if (!user || user.status !== 'active') throw invalidLink()
    return { m, user }
  }

  r.get(`${base}/invites/:token`, resolveCommunity, publicFormLimit(30), async (req, res) => {
    const { m, user } = await byToken(req)
    res.json({
      name: user.name,
      role: m.role,
      phone: user.phone,
      reset: m.invitePurpose === 'reset',
      // Someone who already has an account (in another community) confirms with that password.
      existingAccount: m.invitePurpose === 'invite' && !!user.passwordHash,
    })
  })

  r.post(`${base}/invites/:token`, resolveCommunity, publicFormLimit(10), async (req, res) => {
    const { m, user } = await byToken(req)
    const { password } = z.object({ password: z.string().min(1).max(200) }).parse(req.body)
    const reset = m.invitePurpose === 'reset'
    const communityId = req.community!._id
    const set: Record<string, unknown> = {}
    if (!reset && user.passwordHash) {
      if (!(await verifyPassword(password, user.passwordHash))) throw badRequest('That is not the password of your existing account', { password: 'wrong' })
    } else {
      const weak = weakPassword(password)
      if (weak) throw badRequest(weak, { password: 'weak' })
      Object.assign(set, { passwordHash: await hashPassword(password), passwordChangedAt: new Date(), failedLogins: 0 })
    }
    await withActivity(req, async (session) => {
      const claimed = await Membership.updateOne(
        { communityId, _id: m._id, inviteHash: m.inviteHash },
        { $set: { status: 'active' }, $unset: { inviteHash: 1, inviteExpiresAt: 1, invitePurpose: 1 } },
        { session },
      )
      if (claimed.modifiedCount !== 1) throw invalidLink()
      await User.updateOne({ _id: user._id }, { $set: { ...set, lastLoginAt: new Date() }, $unset: { lockedUntil: 1 } }, { session })
      // A reset logs out every other device, in case someone else knew the old password.
      if (reset) await Session.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'password_reset' } }, { session })
      return {
        result: null,
        activity: {
          communityId,
          action: reset ? 'auth.password_reset' : 'team.joined',
          actor: { userId: user._id, name: user.name, role: m.role },
          entity: { type: 'membership', id: m._id, label: user.name },
          meta: { targetUserId: user._id },
        },
      }
    })
    const membership = { ...m, status: 'active' } as MembershipDoc
    const { accessToken, session } = await openSession(req, res, user, membership)
    await recordActivity(req, { communityId, action: 'auth.login', actor: { userId: user._id, name: user.name, role: m.role }, entity: { type: 'session', id: session._id }, meta: { method: reset ? 'reset_link' : 'invite' } })
    res.json(sessionReply(accessToken, user, membership, req.community!.slug))
  })

  return r
}
