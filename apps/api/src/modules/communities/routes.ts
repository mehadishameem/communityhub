import { Router } from 'express'
import { resolveCommunity } from '../../middleware/tenant.js'

export const communitiesRouter = Router({ mergeParams: true })

/** The public face of a community: what the website needs before anyone logs in. */
communitiesRouter.get('/communities/:slug/public', resolveCommunity, (req, res) => {
  const c = req.community!
  res.json({ slug: c.slug, name: c.name, tagline: c.tagline, logoText: c.logoText, brand: c.brand, accent: c.accent, locale: c.locale })
})
