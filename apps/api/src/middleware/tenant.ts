import type { RequestHandler } from 'express'
import { Community, type CommunityDoc } from '../models/Community.js'
import { notFound } from '../lib/errors.js'

declare module 'express-serve-static-core' {
  interface Request {
    community?: CommunityDoc
  }
}

/**
 * Communities change rarely but are needed on every request, so they are kept in memory for a
 * minute (saves one database round trip per request). Settings changes clear the entry at once.
 */
const TTL_MS = process.env.NODE_ENV === 'test' ? 0 : 60_000
const cache = new Map<string, { doc: CommunityDoc; at: number }>()

export const forgetCommunity = (slug?: string) => (slug ? cache.delete(slug) : cache.clear())

/**
 * Looks up /communities/:slug and puts the community on req, or answers 404. A pending community
 * (waiting for approval) is found too, so its owner can set it up; the website shows visitors a
 * "waiting for approval" page instead of its content.
 */
export const resolveCommunity: RequestHandler = async (req, _res, next) => {
  const slug = String(req.params.slug ?? '').toLowerCase()
  const hit = cache.get(slug)
  if (hit && Date.now() - hit.at < TTL_MS) {
    req.community = hit.doc
    return next()
  }
  const community = await Community.findOne({ slug, status: { $in: ['active', 'pending'] } }).lean<CommunityDoc>()
  if (!community) return next(notFound('Community not found'))
  if (TTL_MS) cache.set(slug, { doc: community, at: Date.now() })
  req.community = community
  next()
}
