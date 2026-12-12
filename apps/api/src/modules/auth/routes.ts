import { Router, type Request, type RequestHandler } from 'express'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { z } from 'zod'
import { Types } from 'mongoose'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, requireAuth } from '../../middleware/auth.js'
import { AppError, badRequest, forbidden, notFound, unauthorized } from '../../lib/errors.js'
import { burnTime, hashPassword, verifyPassword, weakPassword } from '../../lib/password.js'
import { describeDevice, maskLogin, parseLogin } from '../../lib/identity.js'
import { ACCESS_TTL_SECONDS, REFRESH_TTL_DAYS, randomToken, sha256, signAccessToken } from '../../lib/tokens.js'
import { User, type UserDoc } from '../../models/User.js'
import { Membership, type MembershipDoc } from '../../models/Membership.js'
import { Session, type SessionDoc } from '../../models/Session.js'
import { Activity } from '../../models/Activity.js'
import { Community } from '../../models/Community.js'
import { recordActivity } from '../activity/record.js'
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './cookies.js'

export const MAX_FAILED_LOGINS = 10
export const LOCK_MINUTES = 30
const DAY = 24 * 60 * 60 * 1000

export interface AuthOptions {
  jwtSecret: string
  production: boolean
  appOrigins: string[]
  /** Login attempts per 15 minutes per IP + login name (tests raise this). */
  loginLimit?: number
}

const loginBody = z.object({
  // The app sends the phone-or-email box as `phone`; `login` is accepted too.
  login: z.string().trim().min(1).max(200).optional(),
  phone: z.string().trim().min(1).max(200).optional(),
  password: z.string().min(1).max(200),
})

const passwordBody = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) })

const wrongLogin = () => new AppError(401, 'unauthorized', 'Wrong phone number or password')

/**
 * Cookie-using endpoints (refresh, logout) need a header a plain form or image from another site
 * can't send, and a browser Origin (if any) that is ours. Together with CORS this blocks CSRF.
 */
const requireAppHeader = (origins: string[]): RequestHandler => (req, _res, next) => {
  const origin = req.get('origin')
  if (req.get('x-communityhub') !== '1' || (origin && !origins.includes(origin))) return next(forbidden('Request not allowed'))
  next()
}

/** Opening a session after a login, an accepted invite or a reset link. */
export function sessionTools(opts: Pick<AuthOptions, 'jwtSecret' | 'production'>) {
  /** Opens a session and returns what the app needs. */
  const openSession = async (req: Request, res: Parameters<RequestHandler>[1], user: UserDoc, membership: MembershipDoc) => {
    const refresh = randomToken()
    const device = describeDevice(req.get('user-agent'))
    const seenDevice = await Session.exists({ userId: user._id, device })
    const session = await Session.create({
      userId: user._id,
      communityId: membership.communityId,
      refreshHash: sha256(refresh),
      device,
      ip: req.ip,
      expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * DAY),
    })
    setRefreshCookie(res, refresh, opts.production)
    const accessToken = await signAccessToken({ sub: String(user._id), sid: String(session._id), cid: String(membership.communityId) }, opts.jwtSecret)
    return { session, accessToken, newDevice: !seenDevice }
  }

  const sessionReply = (accessToken: string, user: UserDoc, membership: MembershipDoc, communitySlug?: string) => ({
    accessToken,
    expiresIn: ACCESS_TTL_SECONDS,
    userId: String(user._id),
    name: user.name,
    role: membership.role,
    memberId: membership.memberId ? String(membership.memberId) : undefined,
    community: communitySlug,
    platformAdmin: user.isPlatformAdmin ? true : undefined,
  })
  return { openSession, sessionReply }
}

export function authRouter(opts: AuthOptions) {
  const r = Router()
  const auth = requireAuth(opts.jwtSecret)

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: opts.loginLimit ?? 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${String(req.body?.login ?? req.body?.phone ?? '').trim().toLowerCase()}`,
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'rate_limited', message: 'Too many tries. Please wait 15 minutes and try again.' } })
    },
  })

  const { openSession, sessionReply } = sessionTools(opts)

  // ---- Log in to one community with phone/email + password ----
  r.post('/communities/:slug/auth/login', resolveCommunity, loginLimiter, async (req, res, next) => {
    const body = loginBody.parse(req.body)
    const raw = body.login ?? body.phone ?? ''
    const id = parseLogin(raw)
    if (!id) return next(badRequest('Enter your phone number (01XXXXXXXXX) or email', { login: 'invalid' }))
    const communityId = req.community!._id
    const fail = (reason: string, user?: UserDoc) =>
      recordActivity(req, {
        communityId,
        action: 'auth.login_failed',
        actor: user ? { userId: user._id, name: user.name } : undefined,
        meta: { login: maskLogin(raw), reason, ...(user ? { targetUserId: user._id } : {}) },
      })

    const user = await User.findOne({ ...id, status: 'active' }).select('+passwordHash').lean<UserDoc & { passwordHash?: string }>()
    if (!user || !user.passwordHash) {
      await burnTime(body.password)
      await fail(user ? 'no_password' : 'unknown')
      return next(wrongLogin())
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await fail('locked', user)
      const until = user.lockedUntil.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' })
      return next(new AppError(423, 'locked', `Too many wrong tries. Try again after ${until}, or reset your password.`))
    }

    if (!(await verifyPassword(body.password, user.passwordHash))) {
      const failed = (user.failedLogins ?? 0) + 1
      const lock = failed >= MAX_FAILED_LOGINS
      await User.updateOne(
        { _id: user._id },
        lock ? { $set: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } } : { $set: { failedLogins: failed } },
      )
      await fail(lock ? 'bad_password_locked' : 'bad_password', user)
      return next(wrongLogin())
    }

    const membership = await Membership.findOne({ communityId, userId: user._id, status: 'active' }).lean<MembershipDoc>()
    if (!membership) {
      // Same answer as a wrong password: don't reveal who belongs to which community.
      await fail('not_in_community', user)
      return next(wrongLogin())
    }

    await User.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lastLoginAt: new Date() }, $unset: { lockedUntil: 1 } })
    const { accessToken, newDevice, session } = await openSession(req, res, user, membership)
    await recordActivity(req, {
      communityId,
      action: 'auth.login',
      actor: { userId: user._id, name: user.name, role: membership.role },
      entity: { type: 'session', id: session._id },
      meta: { method: 'password', newDevice },
    })
    res.json(sessionReply(accessToken, user, membership, req.community!.slug))
  })

  // ---- Get a fresh access token (rotates the refresh token) ----
  r.post('/auth/refresh', requireAppHeader(opts.appOrigins), async (req, res, next) => {
    const token = readRefreshCookie(req)
    if (!token) return next(unauthorized('Please log in'))
    const hash = sha256(token)
    const session = await Session.findOne({ refreshHash: hash }).lean<SessionDoc>()

    if (!session) {
      // An old, already-rotated token: someone else may have a copy. Shut that session.
      const stolen = await Session.findOneAndUpdate({ prevRefreshHash: hash, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'reuse' } }).lean<SessionDoc>()
      if (stolen) {
        await recordActivity(req, { communityId: stolen.communityId, action: 'auth.refresh_reuse', actor: { userId: stolen.userId }, entity: { type: 'session', id: stolen._id }, meta: { targetUserId: stolen.userId } })
      }
      clearRefreshCookie(res, opts.production)
      return next(unauthorized('Your session has ended. Please log in again.'))
    }
    if (session.revokedAt || session.expiresAt < new Date()) {
      clearRefreshCookie(res, opts.production)
      return next(unauthorized('Your session has ended. Please log in again.'))
    }

    const [user, membership, community] = await Promise.all([
      User.findById(session.userId).lean<UserDoc>(),
      Membership.findOne({ communityId: session.communityId, userId: session.userId, status: 'active' }).lean<MembershipDoc>(),
      Community.findById(session.communityId).select('slug').lean<{ slug: string }>(),
    ])
    if (!user || user.status !== 'active' || !membership) {
      await Session.updateOne({ _id: session._id }, { $set: { revokedAt: new Date(), revokeReason: 'removed' } })
      clearRefreshCookie(res, opts.production)
      return next(unauthorized('Your access has ended.'))
    }

    const next_ = randomToken()
    const rotated = await Session.findOneAndUpdate(
      { _id: session._id, refreshHash: hash },
      { $set: { refreshHash: sha256(next_), prevRefreshHash: hash, lastSeenAt: new Date(), ip: req.ip } },
    )
    if (!rotated) return next(unauthorized('Please log in again.')) // lost a race with another refresh
    setRefreshCookie(res, next_, opts.production)
    const accessToken = await signAccessToken({ sub: String(user._id), sid: String(session._id), cid: String(session.communityId) }, opts.jwtSecret)
    res.json(sessionReply(accessToken, user, membership, community?.slug))
  })

  // ---- Log out this browser ----
  r.post('/auth/logout', requireAppHeader(opts.appOrigins), async (req, res) => {
    const token = readRefreshCookie(req)
    if (token) {
      const s = await Session.findOneAndUpdate({ refreshHash: sha256(token), revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'logout' } }).lean<SessionDoc>()
      if (s) await recordActivity(req, { communityId: s.communityId, action: 'auth.logout', actor: { userId: s.userId }, entity: { type: 'session', id: s._id } })
    }
    clearRefreshCookie(res, opts.production)
    res.json({ ok: true })
  })

  // ---- Who am I ----
  r.get('/auth/me', auth, (req, res) => {
    const { user, membership, role } = req.auth!
    res.json({ userId: String(user._id), name: user.name, phone: user.phone, email: user.email, role, platformAdmin: !!user.isPlatformAdmin, memberId: membership.memberId ? String(membership.memberId) : undefined })
  })

  // ---- Change my name or email (email is used for Google sign-in and reset codes) ----
  r.patch('/auth/me', auth, async (req, res, next) => {
    const body = z
      .object({ name: z.string().trim().min(2).max(120).optional(), email: z.union([z.literal(''), z.email().max(200)]).optional() })
      .parse(req.body)
    const { user, session } = req.auth!
    const set: Record<string, unknown> = {}
    const unset: Record<string, 1> = {}
    if (body.name) set.name = body.name
    if (body.email !== undefined) {
      const email = body.email.trim().toLowerCase()
      if (!email) {
        if (!user.phone) return next(badRequest('You log in with your email, so it cannot be removed', { email: 'required' }))
        unset.email = 1
      } else {
        if (await User.exists({ email, _id: { $ne: user._id } })) return next(new AppError(409, 'conflict', 'Another account already uses this email', { email: 'taken' }))
        set.email = email
      }
    }
    const after = await User.findByIdAndUpdate(user._id, { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { new: true }).lean<UserDoc>()
    await recordActivity(req, {
      communityId: session.communityId,
      action: 'auth.account_updated',
      actor: actorOf(req),
      before: { name: user.name, email: user.email ?? '' },
      after: { name: after!.name, email: after!.email ?? '' },
    })
    res.json({ userId: String(after!._id), name: after!.name, phone: after!.phone, email: after!.email })
  })

  // ---- My open sessions (devices) ----
  r.get('/auth/sessions', auth, async (req, res) => {
    const { user, session } = req.auth!
    const list = await Session.find({ userId: user._id, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastSeenAt: -1 }).lean<SessionDoc[]>()
    res.json(list.map((s) => ({ id: String(s._id), device: s.device, ip: s.ip, createdAt: s.createdAt, lastSeenAt: s.lastSeenAt, current: String(s._id) === String(session._id) })))
  })

  r.delete('/auth/sessions/:id', auth, async (req, res, next) => {
    const { user } = req.auth!
    if (!Types.ObjectId.isValid(String(req.params.id))) return next(notFound())
    const s = await Session.findOneAndUpdate({ _id: req.params.id, userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'logout_others' } }).lean<SessionDoc>()
    if (!s) return next(notFound('Session not found'))
    await recordActivity(req, { communityId: req.auth!.session.communityId, action: 'auth.session_revoked', actor: actorOf(req), entity: { type: 'session', id: s._id, label: s.device } })
    res.json({ ok: true })
  })

  r.post('/auth/sessions/revoke-others', auth, async (req, res) => {
    const { user, session } = req.auth!
    const out = await Session.updateMany({ userId: user._id, _id: { $ne: session._id }, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'logout_others' } })
    await recordActivity(req, { communityId: session.communityId, action: 'auth.sessions_revoked', actor: actorOf(req), meta: { count: out.modifiedCount } })
    res.json({ ok: true, count: out.modifiedCount })
  })

  // ---- My login history (in this community), including failed tries on my account ----
  r.get('/auth/logins', auth, async (req, res) => {
    const { user, session } = req.auth!
    const rows = await Activity.find({
      communityId: session.communityId,
      action: { $in: ['auth.login', 'auth.login_failed', 'auth.logout', 'auth.refresh_reuse', 'auth.password_changed', 'auth.sessions_revoked'] },
      $or: [{ 'actor.userId': user._id }, { 'meta.targetUserId': user._id }],
    })
      .sort({ at: -1 })
      .limit(50)
      .lean()
    res.json(rows.map((a) => ({ at: a.at, action: a.action, device: a.context?.device, ip: a.context?.ip, reason: (a.meta as { reason?: string } | undefined)?.reason })))
  })

  // ---- Change my password (logs out my other devices) ----
  r.post('/auth/password', auth, async (req, res, next) => {
    const body = passwordBody.parse(req.body)
    const { user, session } = req.auth!
    const withHash = await User.findById(user._id).select('+passwordHash').lean<UserDoc & { passwordHash?: string }>()
    if (!withHash?.passwordHash || !(await verifyPassword(body.currentPassword, withHash.passwordHash))) return next(badRequest('Your current password is not right', { currentPassword: 'wrong' }))
    const weak = weakPassword(body.newPassword)
    if (weak) return next(badRequest(weak, { newPassword: 'weak' }))
    await User.updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(body.newPassword), passwordChangedAt: new Date() } })
    const out = await Session.updateMany({ userId: user._id, _id: { $ne: session._id }, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'password_changed' } })
    await recordActivity(req, { communityId: session.communityId, action: 'auth.password_changed', actor: actorOf(req), meta: { otherSessionsClosed: out.modifiedCount } })
    res.json({ ok: true })
  })

  return r
}
