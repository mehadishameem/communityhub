import { Router, type RequestHandler } from 'express'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { z } from 'zod'
import { Types } from 'mongoose'
import { requireAuth } from '../../middleware/auth.js'
import { forgetCommunity } from '../../middleware/tenant.js'
import { AppError, badRequest, forbidden, notFound } from '../../lib/errors.js'
import { hashPassword, verifyPassword, weakPassword } from '../../lib/password.js'
import { normaliseEmail, parseLogin } from '../../lib/identity.js'
import { Community, type CommunityDoc } from '../../models/Community.js'
import { User, type UserDoc } from '../../models/User.js'
import { Membership, type MembershipDoc } from '../../models/Membership.js'
import { Member } from '../../models/Member.js'
import { Fund } from '../../models/Money.js'
import { recordActivity, withActivity } from '../activity/record.js'
import { sessionTools } from '../auth/routes.js'
import { GENERAL_FUND } from '../data/ledger.js'
import { settingsBody } from '../data/settings.js'

/** Web addresses that belong to CommunityHub's own pages, so no community may take them. */
export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'auth', 'c', 'communities', 'community', 'communityhub', 'dashboard', 'help', 'login', 'logout',
  'me', 'new', 'platform', 'register', 'settings', 'signup', 'start', 'static', 'support', 'www',
])
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/
const DOMAIN_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

const slugProblem = (slug: string) =>
  !SLUG_RE.test(slug) ? 'Use 3–40 small English letters, numbers or dashes (like rupganj-youth)' : RESERVED_SLUGS.has(slug) ? 'This web address is reserved' : null

const createBody = settingsBody
  .pick({ name: true, tagline: true, logoText: true, logoUrl: true, brand: true, accent: true, locale: true, monthlyDue: true, modules: true, paymentMethods: true, contact: true })
  .extend({
    slug: z.string().trim().toLowerCase(),
    owner: z.object({
      name: z.string().trim().min(2, 'Enter your name').max(120),
      /** Phone (01XXXXXXXXX) or email: what the owner will log in with. */
      login: z.string().trim().min(3).max(200),
      email: z.union([z.literal(''), z.email().max(200)]).optional(),
      password: z.string().min(1).max(200),
    }),
  })

const reviewBody = z
  .object({
    status: z.enum(['active', 'rejected', 'closed']).optional(),
    note: z.string().trim().max(500).optional(),
    domains: z.array(z.string().trim().toLowerCase().regex(DOMAIN_RE, 'Use a web address like gunaighor.org')).max(5).optional(),
  })
  .refine((b) => b.status || b.domains, 'Nothing to change')

export interface PlatformOptions {
  jwtSecret: string
  production: boolean
  /** New communities go live at once (no approval). Off by default. */
  autoApprove?: boolean
  /** New communities per hour per IP (tests raise this). */
  createLimit?: number
}

/** Only CommunityHub's own administrators. */
const platformAdmin: RequestHandler = (req, _res, next) => (req.auth?.user.isPlatformAdmin ? next() : next(forbidden('Only CommunityHub administrators can do this')))

export function platformRouter(opts: PlatformOptions) {
  const r = Router()
  const auth = requireAuth(opts.jwtSecret)
  const { openSession, sessionReply } = sessionTools(opts)

  const createLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: opts.createLimit ?? 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'rate_limited', message: 'Too many new communities from here. Please try again in an hour.' } })
    },
  })

  // ---- Public list of communities (CommunityHub home page) ----
  r.get('/communities', async (_req, res) => {
    const list = await Community.find({ status: 'active', listed: { $ne: false } })
      .select('slug name tagline logoText logoUrl brand createdAt')
      .sort({ createdAt: 1 })
      .limit(500)
      .lean<CommunityDoc[]>()
    res.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300')
    res.json(list.map((c) => ({ slug: c.slug, name: c.name, tagline: c.tagline, logoText: c.logoText, logoUrl: c.logoUrl || undefined, brand: c.brand })))
  })

  // ---- Is this web address free? (wizard checks as you type) ----
  r.get('/communities-check/:slug', async (req, res) => {
    const slug = String(req.params.slug).toLowerCase()
    const problem = slugProblem(slug) ?? ((await Community.exists({ slug })) ? 'This web address is taken' : null)
    res.json({ slug, available: !problem, reason: problem ?? undefined })
  })

  // ---- Which community does a custom web address open? ----
  r.get('/domains/:host', async (req, res, next) => {
    const host = String(req.params.host).toLowerCase().replace(/^www\./, '')
    const c = await Community.findOne({ domains: host, status: 'active' }).select('slug').lean<CommunityDoc>()
    if (!c) return next(notFound('No community uses this address'))
    res.set('Cache-Control', 'public, max-age=300, s-maxage=300')
    res.json({ slug: c.slug })
  })

  // ---- Create a community. The creator becomes its owner and is logged in. ----
  r.post('/communities', createLimiter, async (req, res, next) => {
    const body = createBody.parse(req.body)
    const slug = body.slug
    const problem = slugProblem(slug)
    if (problem) return next(badRequest(problem, { slug: 'invalid' }))
    if (!body.name?.en?.trim() && !body.name?.bn?.trim()) return next(badRequest('Enter the community name', { name: 'required' }))
    const id = parseLogin(body.owner.login)
    if (!id) return next(badRequest('Enter your phone number (01XXXXXXXXX) or email', { login: 'invalid' }))
    if (await Community.exists({ slug })) return next(new AppError(409, 'conflict', 'This web address is taken', { slug: 'taken' }))

    // Someone who already has an account (in another community) proves it with that password.
    const existing = await User.findOne(id).select('+passwordHash').lean<UserDoc & { passwordHash?: string }>()
    if (existing) {
      if (existing.status !== 'active' || !existing.passwordHash || !(await verifyPassword(body.owner.password, existing.passwordHash)))
        return next(new AppError(409, 'conflict', 'You already have a CommunityHub account. Enter that account\'s password.', { password: 'existing_account' }))
    } else {
      const weak = weakPassword(body.owner.password)
      if (weak) return next(badRequest(weak, { password: 'weak' }))
    }
    const email = body.owner.email ? normaliseEmail(body.owner.email) : 'email' in id ? id.email : undefined
    if (!existing && email && 'phone' in id && (await User.exists({ email }))) return next(new AppError(409, 'conflict', 'This email already has an account', { email: 'taken' }))

    const status = opts.autoApprove ? 'active' : 'pending'
    const name = { en: body.name?.en?.trim() || body.name!.bn.trim(), bn: body.name?.bn?.trim() || body.name!.en.trim() }
    const { user, membership, community } = await withActivity(req, async (session) => {
      const user =
        existing ??
        (
          await User.create(
            [{ name: body.owner.name, ...id, ...(email ? { email } : {}), passwordHash: await hashPassword(body.owner.password), passwordChangedAt: new Date() }],
            { session },
          )
        )[0].toObject<UserDoc>()
      const [community] = await Community.create(
        [
          {
            slug,
            name,
            tagline: body.tagline ?? { en: '', bn: '' },
            logoText: body.logoText || name.en.split(/\s+/).map((w) => w[0]).join('').slice(0, 4).toUpperCase(),
            logoUrl: body.logoUrl || undefined,
            brand: body.brand,
            accent: body.accent,
            locale: body.locale ?? 'bn',
            monthlyDue: body.monthlyDue ?? 0,
            ...(body.modules ? { modules: body.modules } : {}),
            paymentMethods: body.paymentMethods ?? [],
            contact: { phones: [], email: email ?? '', address: '', hours: '', ...body.contact },
            status,
            createdBy: user._id,
          },
        ],
        { session },
      )
      const [membership] = await Membership.create([{ communityId: community._id, userId: user._id, role: 'owner', status: 'active' }], { session })
      await Fund.create([{ communityId: community._id, key: GENERAL_FUND.key, name: GENERAL_FUND.name }], { session })
      return {
        result: { user, membership: membership.toObject<MembershipDoc>(), community: community.toObject<CommunityDoc>() },
        activity: {
          communityId: community._id,
          action: 'community.created',
          actor: { userId: user._id, name: user.name, role: 'owner' },
          entity: { type: 'community', id: community._id, label: name.en },
          meta: { slug, status, existingAccount: !!existing },
        },
      }
    })

    const { accessToken } = await openSession(req, res, user, membership)
    res.status(201).json({ community: { slug: community.slug, status: community.status }, session: sessionReply(accessToken, user, membership, community.slug) })
  })

  // ---------------- CommunityHub administrators ----------------

  r.get('/platform/communities', auth, platformAdmin, async (req, res) => {
    const status = z.enum(['pending', 'active', 'rejected', 'closed']).optional().parse(req.query.status || undefined)
    const list = await Community.find(status ? { status } : {}).select('-logoUrl -content').sort({ createdAt: -1 }).limit(500).lean<CommunityDoc[]>()
    const ids = list.map((c) => c._id)
    const [owners, counts] = await Promise.all([
      Membership.find({ communityId: { $in: ids }, role: 'owner', status: 'active' }).lean<MembershipDoc[]>(),
      Member.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { communityId: { $in: ids } } }, { $group: { _id: '$communityId', n: { $sum: 1 } } }]),
    ])
    const users = await User.find({ _id: { $in: owners.map((o) => o.userId) } }).select('name phone email').lean<UserDoc[]>()
    const userById = new Map(users.map((u) => [String(u._id), u]))
    const countBy = new Map(counts.map((c) => [String(c._id), c.n]))
    res.json(
      list.map((c) => ({
        id: String(c._id),
        slug: c.slug,
        name: c.name,
        status: c.status,
        listed: c.listed !== false,
        domains: c.domains ?? [],
        createdAt: c.createdAt,
        reviewedAt: c.reviewedAt,
        reviewNote: c.reviewNote,
        members: countBy.get(String(c._id)) ?? 0,
        owners: owners
          .filter((o) => String(o.communityId) === String(c._id))
          .map((o) => userById.get(String(o.userId)))
          .filter(Boolean)
          .map((u) => ({ name: u!.name, phone: u!.phone, email: u!.email })),
      })),
    )
  })

  r.patch('/platform/communities/:id', auth, platformAdmin, async (req, res, next) => {
    if (!Types.ObjectId.isValid(String(req.params.id))) return next(notFound())
    const body = reviewBody.parse(req.body)
    const before = await Community.findById(req.params.id).lean<CommunityDoc>()
    if (!before) return next(notFound('Community not found'))
    if (body.domains?.length) {
      const clash = await Community.exists({ _id: { $ne: before._id }, domains: { $in: body.domains } })
      if (clash) return next(new AppError(409, 'conflict', 'Another community already uses this address', { domains: 'taken' }))
    }
    const set: Record<string, unknown> = {}
    if (body.status) Object.assign(set, { status: body.status, reviewedAt: new Date(), reviewNote: body.note ?? '' })
    if (body.domains) set.domains = [...new Set(body.domains)]
    const after = await Community.findByIdAndUpdate(before._id, { $set: set }, { new: true, runValidators: true }).lean<CommunityDoc>()
    const action = body.status
      ? body.status === 'active'
        ? before.status === 'pending' ? 'community.approved' : 'community.reopened'
        : `community.${body.status}`
      : 'community.domains_changed'
    await recordActivity(req, {
      communityId: before._id,
      action,
      actor: { userId: req.auth!.user._id, name: req.auth!.user.name, role: 'platform' },
      entity: { type: 'community', id: before._id, label: before.name?.en || before.slug },
      before: { status: before.status, domains: before.domains ?? [] },
      after: { status: after!.status, domains: after!.domains ?? [] },
      reason: body.note || undefined,
    })
    forgetCommunity(before.slug)
    res.json({ id: String(after!._id), slug: after!.slug, status: after!.status, domains: after!.domains ?? [] })
  })

  return r
}
