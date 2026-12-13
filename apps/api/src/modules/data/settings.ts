import { Router } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { createHash, randomBytes } from 'node:crypto'
import { forgetCommunity, resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, permit } from '../../middleware/auth.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { DAY_RE, thisMonthBD, todayBD } from '../../lib/dates.js'
import { toClient } from '../../lib/clientJson.js'
import { Community, MODULE_KEYS, type CommunityDoc } from '../../models/Community.js'
import { Fund, Campaign, Notice, Payment, Donation, Expense, Pledge, type CampaignDoc } from '../../models/Money.js'
import { withActivity } from '../activity/record.js'
import { optionalAuth, visibleTo } from './access.js'
import { GENERAL_FUND, ensureCurrentDues, pruneUnpaidDues, campaignTotals, checkFund, ensureGeneralFund, fundBalances, yearSummary } from './ledger.js'

const id = z.string().refine(Types.ObjectId.isValid, 'invalid id')
const oid = (v: string) => new Types.ObjectId(v)
const text = (max: number) => z.string().trim().max(max)
const L = (max: number) => z.object({ en: text(max), bn: text(max) })
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #0b5d3b')
const day = z.string().regex(DAY_RE, 'Use a date like 2026-12-31')

/** Everything an admin can change in Settings. Each part is optional. */
export const settingsBody = z
  .object({
    name: L(120),
    tagline: L(200),
    logoText: text(6),
    // A small resized image (data URL) until file storage arrives.
    logoUrl: z.union([z.literal(''), z.string().max(250_000).regex(/^data:image\/(png|jpeg|webp|svg\+xml)[;,]/, 'Logo must be an image')]),
    brand: color,
    accent: color,
    locale: z.enum(['bn', 'en']),
    listed: z.boolean(),
    monthlyDue: z.number().int().min(0).max(100_000_000),
    duesFund: text(40),
    duesFrom: z.union([z.literal(''), z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2026-04')]),
    modules: z.object(Object.fromEntries(MODULE_KEYS.map((k) => [k, z.boolean()]))).partial(),
    visibility: z.object({ contributions: z.enum(['public', 'members']), finances: z.enum(['public', 'members']) }),
    contact: z.object({
      phones: z.array(z.object({ name: text(60), number: text(20) })).max(10),
      email: z.union([z.literal(''), z.email().max(200)]),
      address: text(300),
      hours: text(120),
      /** A Google Maps (or other map) link for the address. */
      mapUrl: z.union([z.literal(''), z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'Use a link starting with https://')]).optional(),
    }),
    paymentMethods: z
      .array(z.object({ id: text(40).min(1), type: z.enum(['mobile', 'bkash', 'nagad', 'bank', 'cash']), label: text(80).min(1), account: text(80), note: text(200).optional() }))
      .max(10),
    content: z.object({
      headline: L(200),
      intro: L(1000),
      foundedYear: z.number().int().min(1900).max(2100),
      story: L(5000),
      quote: z.object({ text: L(500), by: L(120) }),
      services: z.array(z.object({ icon: z.enum(['relief', 'education', 'health', 'blood', 'water', 'elderly', 'mosque', 'sports']), title: L(100), body: L(500) })).max(12),
      impact: z.array(z.object({ value: text(30), label: L(100) })).max(8),
      stories: z.array(z.object({ date: text(10), tag: L(40), title: L(150), body: L(2000) })).max(30),
      committee: z.array(z.object({ name: text(100), role: L(60), phone: text(20).optional() })).max(40),
      faqs: z.array(z.object({ q: L(300), a: L(2000) })).max(30),
    }),
  })
  .partial()

const year = () => Number(todayBD().slice(0, 4))

/** Home page text for a new community, until an admin writes their own in Settings. */
export const defaultContent = (c: CommunityDoc) => ({
  headline: { en: c.name?.en ?? '', bn: c.name?.bn || c.name?.en || '' },
  intro: { en: c.tagline?.en ?? '', bn: c.tagline?.bn ?? '' },
  foundedYear: year(),
  story: { en: '', bn: '' },
  quote: { text: { en: '', bn: '' }, by: { en: '', bn: '' } },
  services: [],
  impact: [],
  stories: [],
  committee: [],
  faqs: [],
})

/** The community as the website's Community type. */
export const publicCommunity = (c: CommunityDoc) => ({
  slug: c.slug,
  status: c.status === 'pending' ? 'pending' : 'active',
  listed: c.listed !== false,
  name: c.name,
  tagline: c.tagline,
  logoText: c.logoText,
  logoUrl: c.logoUrl || undefined,
  brand: c.brand,
  accent: c.accent,
  locale: c.locale,
  currency: c.currency ?? 'BDT',
  monthlyDue: c.monthlyDue ?? 0,
  duesFund: c.duesFund || 'general',
  duesFrom: c.duesFrom || '',
  modules: { ...Object.fromEntries(MODULE_KEYS.map((k) => [k, true])), ...(c.modules as object) },
  visibility: c.visibility ?? { contributions: 'public', finances: 'public' },
  contact: c.contact ?? { phones: [], email: '', address: '', hours: '' },
  paymentMethods: c.paymentMethods ?? [],
  content: c.content ?? defaultContent(c),
})

/** A logo is a big image string: the activity log notes that it changed, not the image itself. */
const forLog = (c: Record<string, unknown>) => ({ ...c, logoUrl: c.logoUrl ? `image #${createHash('sha256').update(String(c.logoUrl)).digest('hex').slice(0, 8)}` : '' })

export function settingsRouter(jwtSecret: string) {
  const r = Router()
  const base = '/communities/:slug'
  const auth = optionalAuth(jwtSecret)

  r.get(`${base}/public`, resolveCommunity, (req, res) => {
    res.json(publicCommunity(req.community!))
  })

  r.patch(`${base}/settings`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const body = settingsBody.parse(req.body)
    const communityId = req.community!._id
    if (body.modules) body.modules = { ...(req.community!.modules as object), ...body.modules }
    if (body.duesFund) await checkFund(communityId, body.duesFund)
    const updated = await withActivity(req, async (session) => {
      const before = await Community.findById(communityId).session(session ?? null).lean<CommunityDoc>()
      const after = await Community.findByIdAndUpdate(communityId, { $set: body }, { new: true, session, runValidators: true }).lean<CommunityDoc>()
      const parts = Object.keys(body)
      return {
        result: after!,
        activity: {
          communityId,
          action: parts.every((p) => p === 'content') ? 'content.home_updated' : 'settings.updated',
          actor: actorOf(req),
          entity: { type: 'community', id: communityId, label: after!.name?.en || after!.slug },
          before: forLog(Object.fromEntries(parts.map((p) => [p, (before as Record<string, unknown>)[p]]))),
          after: forLog(Object.fromEntries(parts.map((p) => [p, (after as Record<string, unknown>)[p]]))),
        },
      }
    })
    forgetCommunity(updated.slug)
    // Moving the start later takes away unpaid months before it; moving it earlier adds them.
    if (body.duesFrom) await pruneUnpaidDues(updated._id, { before: `${body.duesFrom}-01` })
    if (body.monthlyDue !== undefined || body.duesFrom !== undefined) await ensureCurrentDues(updated, true)
    res.json(publicCommunity(updated))
  })

  // ---------------- Funds (খাত) ----------------

  r.get(`${base}/funds`, resolveCommunity, async (req, res) => {
    res.json(await fundBalances(req.community!._id))
  })

  const fundName = z.object({ name: text(60).min(1, 'Name is required') })

  r.post(`${base}/funds`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const { name } = fundName.parse(req.body)
    const communityId = req.community!._id
    await ensureGeneralFund(communityId)
    if (await Fund.exists({ communityId, name })) throw badRequest('A fund with this name already exists', { name: 'taken' })
    const fund = await withActivity(req, async (session) => {
      const [created] = await Fund.create([{ communityId, key: `f${randomBytes(4).toString('hex')}`, name }], { session })
      return { result: created!, activity: { communityId, action: 'fund.created', actor: actorOf(req), entity: { type: 'fund', id: created!._id, label: name }, after: { key: created!.key, name } } }
    })
    res.status(201).json({ id: fund.key, name: fund.name, balance: 0 })
  })

  r.patch(`${base}/funds/:key`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const { name } = fundName.parse(req.body)
    const communityId = req.community!._id
    const key = text(40).parse(req.params.key)
    if (await Fund.exists({ communityId, name, key: { $ne: key } })) throw badRequest('A fund with this name already exists', { name: 'taken' })
    const fund = await withActivity(req, async (session) => {
      const before = await Fund.findOne({ communityId, key }).session(session ?? null)
      if (!before) throw notFound('Fund not found')
      const after = await Fund.findOneAndUpdate({ communityId, key }, { $set: { name } }, { new: true, session })
      return { result: after!, activity: { communityId, action: 'fund.renamed', actor: actorOf(req), entity: { type: 'fund', id: before._id, label: name }, before: { name: before.name }, after: { name } } }
    })
    res.json({ id: fund.key, name: fund.name })
  })

  r.delete(`${base}/funds/:key`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const communityId = req.community!._id
    const key = text(40).parse(req.params.key)
    if (key === GENERAL_FUND.key) throw badRequest('The general fund cannot be removed')
    const used = (await Promise.all([Payment, Donation, Expense, Pledge, Campaign].map((m) => (m as typeof Payment).exists({ communityId, fund: key })))).some(Boolean)
    if (used) throw badRequest('This fund already has money records or appeals. Rename it instead.')
    await withActivity(req, async (session) => {
      const before = await Fund.findOneAndDelete({ communityId, key }, { session })
      if (!before) throw notFound('Fund not found')
      return { result: null, activity: { communityId, action: 'fund.deleted', actor: actorOf(req), entity: { type: 'fund', id: before._id, label: before.name }, before: { key, name: before.name } } }
    })
    res.json({ ok: true })
  })

  // ---------------- Appeals (সহায়তা আহ্বান) ----------------

  const withRaised = (c: CampaignDoc, totals: Map<string, number>) => ({ ...toClient(c as never), raised: totals.get(String(c._id)) ?? 0 })

  r.get(`${base}/campaigns`, resolveCommunity, async (req, res) => {
    const communityId = req.community!._id
    const [list, totals] = await Promise.all([Campaign.find({ communityId }).sort({ createdAt: -1 }).lean<CampaignDoc[]>(), campaignTotals(communityId)])
    res.json(list.map((c) => withRaised(c, totals)))
  })

  const campaignBody = z.object({
    title: text(150).min(1, 'Title is required'),
    description: text(2000).default(''),
    goal: z.number().int().positive('Set a goal amount').max(10_000_000_000),
    endsAt: day,
    fund: text(40).default('general'),
    closed: z.boolean().optional(),
  })

  r.post(`${base}/campaigns`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const body = campaignBody.parse(req.body)
    const communityId = req.community!._id
    await checkFund(communityId, body.fund)
    const c = await withActivity(req, async (session) => {
      const [created] = await Campaign.create([{ communityId, ...body, closed: false }], { session })
      return { result: created!, activity: { communityId, action: 'campaign.created', actor: actorOf(req), entity: { type: 'campaign', id: created!._id, label: created!.title }, after: created!.toObject() } }
    })
    res.status(201).json({ ...c.toJSON(), raised: 0 })
  })

  r.patch(`${base}/campaigns/:id`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const campaignId = id.parse(req.params.id)
    const body = campaignBody.partial().parse(req.body)
    const communityId = req.community!._id
    if (body.fund) await checkFund(communityId, body.fund)
    const totals = await campaignTotals(communityId)
    const updated = await withActivity(req, async (session) => {
      const before = await Campaign.findOne({ communityId, _id: oid(campaignId) }).session(session ?? null)
      if (!before) throw notFound('Appeal not found')
      // Money already raised stays with its fund, so the fund can't change after the first gift.
      const hasMoney = (totals.get(campaignId) ?? 0) > 0 || (await Donation.exists({ communityId, campaignId: before._id }))
      if (body.fund && body.fund !== before.fund && hasMoney) throw badRequest('This appeal already has money. Its fund cannot change.')
      const set = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
      const after = await Campaign.findOneAndUpdate({ communityId, _id: before._id }, { $set: set }, { new: true, session, runValidators: true })
      const action = body.closed === true && !before.closed ? 'campaign.closed' : body.closed === false && before.closed ? 'campaign.reopened' : 'campaign.updated'
      return { result: after!, activity: { communityId, action, actor: actorOf(req), entity: { type: 'campaign', id: before._id, label: after!.title }, before: before.toObject(), after: after!.toObject() } }
    })
    res.json({ ...updated.toJSON(), raised: totals.get(campaignId) ?? 0 })
  })

  // ---------------- Notices ----------------

  r.get(`${base}/notices`, resolveCommunity, async (req, res) => {
    const list = await Notice.find({ communityId: req.community!._id }).sort({ pinned: -1, date: -1, _id: -1 }).limit(200).lean()
    res.json(list.map((n) => toClient(n as never)))
  })

  const noticeBody = z.object({ title: text(150).min(1, 'Title is required'), body: text(5000).default(''), pinned: z.boolean().default(false) })

  r.post(`${base}/notices`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const body = noticeBody.parse(req.body)
    const communityId = req.community!._id
    const n = await withActivity(req, async (session) => {
      const [created] = await Notice.create([{ communityId, ...body, date: todayBD() }], { session })
      return { result: created!, activity: { communityId, action: 'notice.created', actor: actorOf(req), entity: { type: 'notice', id: created!._id, label: created!.title }, after: created!.toObject() } }
    })
    res.status(201).json(n.toJSON())
  })

  r.patch(`${base}/notices/:id`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const noticeId = id.parse(req.params.id)
    // No defaults here: a field left out stays as it is.
    const body = z.object({ title: text(150).min(1, 'Title is required'), body: text(5000), pinned: z.boolean() }).partial().strict().parse(req.body ?? {})
    const communityId = req.community!._id
    const updated = await withActivity(req, async (session) => {
      const before = await Notice.findOne({ communityId, _id: oid(noticeId) }).session(session ?? null)
      if (!before) throw notFound('Notice not found')
      const set = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
      const after = await Notice.findOneAndUpdate({ communityId, _id: before._id }, { $set: set }, { new: true, session, runValidators: true })
      return { result: after!, activity: { communityId, action: 'notice.updated', actor: actorOf(req), entity: { type: 'notice', id: before._id, label: after!.title }, before: before.toObject(), after: after!.toObject() } }
    })
    res.json(updated.toJSON())
  })

  r.delete(`${base}/notices/:id`, resolveCommunity, auth, permit('settings.manage'), async (req, res) => {
    const noticeId = id.parse(req.params.id)
    const communityId = req.community!._id
    await withActivity(req, async (session) => {
      const before = await Notice.findOneAndDelete({ communityId, _id: oid(noticeId) }, { session })
      if (!before) throw notFound('Notice not found')
      return { result: null, activity: { communityId, action: 'notice.deleted', actor: actorOf(req), entity: { type: 'notice', id: before._id, label: before.title }, before: before.toObject() } }
    })
    res.json({ ok: true })
  })

  // ---------------- Reports ----------------

  r.get(`${base}/reports/summary`, resolveCommunity, auth, visibleTo('finances'), async (req, res) => {
    const year = z.coerce.number().int().min(2000).max(2100).optional().parse(req.query.year) ?? thisMonthBD().year
    res.json(await yearSummary(req.community!._id, year))
  })

  return r
}
