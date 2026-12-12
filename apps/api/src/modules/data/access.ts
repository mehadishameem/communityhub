import type { Request, RequestHandler } from 'express'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { requireAuth, actorOf } from '../../middleware/auth.js'
import { can, type Permission } from '../../lib/permissions.js'
import { AppError, unauthorized } from '../../lib/errors.js'

/** Logs the person in if they sent a token; lets visitors through otherwise. */
export const optionalAuth = (secret: string): RequestHandler => {
  const required = requireAuth(secret)
  return (req, res, next) => (req.get('authorization') ? required(req, res, next) : next())
}

export const allowed = (req: Request, perm: Permission) => can(req.auth?.role, perm)
/** Team members who handle members and money see full records (phones, transaction IDs). */
export const isStaff = (req: Request) => allowed(req, 'members.manage') || allowed(req, 'payments.record')
/** The member record linked to the logged-in person, if any. */
export const ownMemberId = (req: Request) => (req.auth?.membership.memberId ? String(req.auth.membership.memberId) : undefined)

/**
 * The community chooses whether contributions and finances are public or for members only.
 * "members" means anyone logged in to this community.
 */
export const visibleTo = (kind: 'contributions' | 'finances'): RequestHandler => (req, _res, next) => {
  const setting = (req.community?.visibility as { contributions?: string; finances?: string } | undefined)?.[kind] ?? 'public'
  if (setting === 'public' || req.auth) return next()
  next(unauthorized('Please log in to see this'))
}

export const mustLogIn: RequestHandler = (req, _res, next) => (req.auth ? next() : next(unauthorized()))

/** Who did it, for the money records' "recorded by" fields. */
export const actorName = (req: Request) => actorOf(req)?.name ?? 'Website visitor'

/** Visitors (not logged in) may send a few forms: join requests, gift reports, promises. */
export const publicFormLimit = (limit = 10) =>
  rateLimit({
    windowMs: 60 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => !!req.auth,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'rate_limited', message: 'Too many requests. Please try again in an hour.' } })
    },
  })

export const conflict = (message: string) => new AppError(409, 'conflict', message)
