import { Router } from 'express'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { z } from 'zod'
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { resolveCommunity } from '../../middleware/tenant.js'
import { AppError, badRequest, unauthorized } from '../../lib/errors.js'
import { hashPassword, weakPassword } from '../../lib/password.js'
import { maskLogin, normaliseEmail } from '../../lib/identity.js'
import { verifyGoogleToken } from '../../lib/google.js'
import { mailEnabled, sendMail } from '../../lib/mail.js'
import { User, type UserDoc } from '../../models/User.js'
import { Membership, type MembershipDoc } from '../../models/Membership.js'
import { Session } from '../../models/Session.js'
import { ResetCode, type ResetCodeDoc } from '../../models/ResetCode.js'
import { recordActivity } from '../activity/record.js'
import { sessionTools } from './routes.js'

export const RESET_CODE_MINUTES = 15
export const RESET_CODE_TRIES = 5

export interface AccountOptions {
  jwtSecret: string
  production: boolean
  /** "Sign in with Google" is shown only when this is set. */
  googleClientId?: string
  /** Tries per 15 minutes per IP + email (tests raise this). */
  resetLimit?: number
}

const email = z.email().max(200).transform(normaliseEmail)
const notAvailable = (what: string) => new AppError(503, 'not_configured', `${what} is not set up on this site yet`)

/** Google sign-in, and resetting a forgotten password with a code sent by email. */
export function accountRouter(opts: AccountOptions) {
  const r = Router()
  const { openSession, sessionReply } = sessionTools(opts)
  const codeHash = (userId: unknown, code: string) => createHmac('sha256', opts.jwtSecret).update(`reset:${String(userId)}:${code}`).digest('base64url')

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: opts.resetLimit ?? 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${String(req.body?.email ?? '').trim().toLowerCase()}`,
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'rate_limited', message: 'Too many tries. Please wait 15 minutes and try again.' } })
    },
  })

  // ---- What this site has switched on (the website asks once) ----
  r.get('/config', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300, s-maxage=300')
    res.json({ googleClientId: opts.googleClientId || undefined, emailReset: mailEnabled() })
  })

  // ---- Sign in with Google: works for people whose account has the same (verified) email ----
  r.post('/communities/:slug/auth/google', resolveCommunity, async (req, res, next) => {
    if (!opts.googleClientId) return next(notAvailable('Google sign-in'))
    const { credential } = z.object({ credential: z.string().min(20).max(5000) }).parse(req.body)
    const google = await verifyGoogleToken(credential, opts.googleClientId)
    if (!google) return next(unauthorized('Google sign-in did not work. Please try again.'))
    const communityId = req.community!._id

    const user = await User.findOne({ status: 'active', $or: [{ googleId: google.sub }, ...(google.email ? [{ email: google.email }] : [])] }).lean<UserDoc>()
    const membership = user ? await Membership.findOne({ communityId, userId: user._id, status: 'active' }).lean<MembershipDoc>() : null
    if (!user || !membership) {
      await recordActivity(req, {
        communityId,
        action: 'auth.login_failed',
        actor: user ? { userId: user._id, name: user.name } : undefined,
        meta: { login: google.email ? maskLogin(google.email) : 'google', reason: user ? 'not_in_community' : 'unknown', method: 'google', ...(user ? { targetUserId: user._id } : {}) },
      })
      return next(unauthorized('This Google account is not on this community’s team. Log in with your phone number, or ask an admin to add this email to your account.'))
    }

    await User.updateOne({ _id: user._id }, { $set: { googleId: google.sub, lastLoginAt: new Date(), failedLogins: 0 }, $unset: { lockedUntil: 1 } })
    const { accessToken, newDevice, session } = await openSession(req, res, user, membership)
    await recordActivity(req, {
      communityId,
      action: 'auth.login',
      actor: { userId: user._id, name: user.name, role: membership.role },
      entity: { type: 'session', id: session._id },
      meta: { method: 'google', newDevice },
    })
    res.json(sessionReply(accessToken, user, membership, req.community!.slug))
  })

  // ---- Forgot password: email a 6-digit code (same answer whether or not the email is known) ----
  r.post('/communities/:slug/auth/forgot', resolveCommunity, limiter, async (req, res, next) => {
    if (!mailEnabled()) return next(notAvailable('Email'))
    const body = z.object({ email }).parse(req.body)
    const communityId = req.community!._id
    const user = await User.findOne({ email: body.email, status: 'active' }).lean<UserDoc>()
    const member = user && (await Membership.exists({ communityId, userId: user._id, status: 'active' }))
    if (user && member) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
      await ResetCode.deleteMany({ userId: user._id, communityId })
      await ResetCode.create({ userId: user._id, communityId, codeHash: codeHash(user._id, code), expiresAt: new Date(Date.now() + RESET_CODE_MINUTES * 60_000) })
      const name = req.community!.name?.bn || req.community!.name?.en || req.community!.slug
      try {
        await sendMail({
          to: body.email,
          subject: `${code} — ${name} password reset / পাসওয়ার্ড রিসেট`,
          text:
            `আপনার পাসওয়ার্ড রিসেট কোড: ${code}\nকোডটি ${RESET_CODE_MINUTES} মিনিট কাজ করবে। আপনি না চাইলে এই ইমেইল উপেক্ষা করুন।\n\n` +
            `Your password reset code for ${req.community!.name?.en || name}: ${code}\nIt works for ${RESET_CODE_MINUTES} minutes. If you didn't ask for it, ignore this email.`,
        })
      } catch (err) {
        req.log?.error({ err }, 'reset email failed')
        return next(new AppError(502, 'email_failed', 'The email could not be sent. Please try again later.'))
      }
      await recordActivity(req, { communityId, action: 'auth.reset_requested', actor: { userId: user._id, name: user.name }, meta: { targetUserId: user._id } })
    }
    res.json({ ok: true })
  })

  // ---- Reset with the code: new password, other devices logged out, and logged in here ----
  r.post('/communities/:slug/auth/reset', resolveCommunity, limiter, async (req, res, next) => {
    const body = z.object({ email, code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'), password: z.string().min(1).max(200) }).parse(req.body)
    const communityId = req.community!._id
    const wrong = () => badRequest('This code is wrong or has expired. Ask for a new one.', { code: 'invalid' })
    const user = await User.findOne({ email: body.email, status: 'active' }).lean<UserDoc>()
    const entry = user ? await ResetCode.findOne({ userId: user._id, communityId, expiresAt: { $gt: new Date() } }).lean<ResetCodeDoc>() : null
    if (!user || !entry || entry.attempts >= RESET_CODE_TRIES) return next(wrong())
    const a = Buffer.from(entry.codeHash)
    const b = Buffer.from(codeHash(user._id, body.code))
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await ResetCode.updateOne({ _id: entry._id }, { $inc: { attempts: 1 } })
      return next(wrong())
    }
    const weak = weakPassword(body.password)
    if (weak) return next(badRequest(weak, { password: 'weak' }))
    const membership = await Membership.findOne({ communityId, userId: user._id, status: 'active' }).lean<MembershipDoc>()
    if (!membership) return next(wrong())

    await ResetCode.deleteMany({ userId: user._id })
    await User.updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(body.password), passwordChangedAt: new Date(), failedLogins: 0 }, $unset: { lockedUntil: 1 } })
    const closed = await Session.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date(), revokeReason: 'password_changed' } })
    const { accessToken, session } = await openSession(req, res, user, membership)
    await recordActivity(req, {
      communityId,
      action: 'auth.password_reset',
      actor: { userId: user._id, name: user.name, role: membership.role },
      entity: { type: 'session', id: session._id },
      meta: { method: 'email_code', otherSessionsClosed: closed.modifiedCount },
    })
    res.json(sessionReply(accessToken, user, membership, req.community!.slug))
  })

  return r
}
