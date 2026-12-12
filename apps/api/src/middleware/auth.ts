import type { Request, RequestHandler } from 'express'
import { Types } from 'mongoose'
import { verifyAccessToken } from '../lib/tokens.js'
import { forbidden, unauthorized } from '../lib/errors.js'
import { Session, type SessionDoc } from '../models/Session.js'
import { User, type UserDoc } from '../models/User.js'
import { Membership, type MembershipDoc } from '../models/Membership.js'
import { can, type Permission, type Role } from '../lib/permissions.js'

export interface AuthContext {
  user: UserDoc
  session: SessionDoc
  membership: MembershipDoc
  role: Role
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext
  }
}

/**
 * Checks the access token, then that its session is still open, the person is still active and
 * still holds a role in that community. Removing someone or logging them out takes effect on
 * their very next request, not when the token runs out.
 */
export const requireAuth = (secret: string): RequestHandler => async (req, _res, next) => {
  const header = req.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const claims = token ? await verifyAccessToken(token, secret) : null
  if (!claims || !Types.ObjectId.isValid(claims.sid)) return next(unauthorized())

  // Session, person and role are looked up together (one database round trip instead of two).
  const [session, user, membership] = await Promise.all([
    Session.findById(claims.sid).lean<SessionDoc>(),
    User.findById(claims.sub).lean<UserDoc>(),
    Types.ObjectId.isValid(claims.cid) ? Membership.findOne({ communityId: new Types.ObjectId(claims.cid), userId: new Types.ObjectId(claims.sub), status: 'active' }).lean<MembershipDoc>() : null,
  ])
  if (!session || session.revokedAt || session.expiresAt < new Date() || String(session.userId) !== claims.sub || String(session.communityId) !== claims.cid) return next(unauthorized('Your session has ended. Please log in again.'))
  if (!user || user.status !== 'active' || !membership) return next(unauthorized('Your access has ended. Please log in again.'))

  // A token from community A must never be used on community B's addresses.
  if (req.community && String(req.community._id) !== String(session.communityId)) return next(forbidden())

  req.auth = { user, session, membership, role: membership.role as Role }
  next()
}

/** Not logged in: 401 (log in). Logged in without the permission: 403. */
export const permit = (perm: Permission): RequestHandler => (req, _res, next) =>
  !req.auth ? next(unauthorized()) : can(req.auth.role, perm) ? next() : next(forbidden())

export const actorOf = (req: Request) =>
  req.auth ? { userId: req.auth.user._id, name: req.auth.user.name, role: req.auth.role } : undefined
