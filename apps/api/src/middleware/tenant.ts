import type { RequestHandler } from 'express'
import { Community, type CommunityDoc } from '../models/Community.js'
import { notFound } from '../lib/errors.js'

declare module 'express-serve-static-core' {
  interface Request {
    community?: CommunityDoc
  }
}

/** Looks up /communities/:slug and puts the community on req, or answers 404. */
export const resolveCommunity: RequestHandler = async (req, _res, next) => {
  const slug = String(req.params.slug ?? '').toLowerCase()
  const community = await Community.findOne({ slug, status: 'active' }).lean<CommunityDoc>()
  if (!community) return next(notFound('Community not found'))
  req.community = community
  next()
}
