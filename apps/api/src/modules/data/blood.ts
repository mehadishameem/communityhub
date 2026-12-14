import { Router, type Request } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, permit } from '../../middleware/auth.js'
import { AppError, notFound } from '../../lib/errors.js'
import { normalisePhone } from '../../lib/identity.js'
import { DAY_RE, todayBD } from '../../lib/dates.js'
import { BloodDonor, BLOOD_GROUPS, type DonorDoc } from '../../models/Blood.js'
import { Member, type MemberDoc } from '../../models/Member.js'
import { recordActivity, withActivity } from '../activity/record.js'
import { allowed, optionalAuth, publicFormLimit } from './access.js'

/** A person can give blood again this many days after the last time. */
export const GAP_DAYS = 90

const id = z.string().refine(Types.ObjectId.isValid, 'invalid id')
const phone = z
  .string()
  .trim()
  .max(20)
  .transform((v, ctx) => {
    const p = normalisePhone(v)
    if (!p) ctx.addIssue({ code: 'custom', message: 'Enter an 11-digit mobile number' })
    return p ?? ''
  })
const day = z.union([z.literal(''), z.string().regex(DAY_RE, 'Use a date like 2026-04-01')])

const fields = {
  name: z.string().trim().min(1, 'Name is required').max(100),
  phone,
  village: z.string().trim().max(100).optional(),
  bloodGroup: z.enum(BLOOD_GROUPS, { message: 'Choose a blood group' }),
  lastDonated: day.optional(),
  available: z.boolean().optional(),
  note: z.string().trim().max(300).optional(),
}
const createBody = z.object(fields)
const updateBody = z
  .object({ ...fields, name: fields.name.optional(), phone: phone.optional(), bloodGroup: fields.bloodGroup.optional(), status: z.enum(['active']).optional() })
  .strict()

const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

/**
 * What each person may see. Visitors: names, groups and who can give, but no phones. Anyone
 * logged in to this community: phones too. The committee: also notes and offers waiting for a check.
 */
const view = (d: DonorDoc, req: Request) => {
  const nextDate = d.lastDonated ? addDays(d.lastDonated, GAP_DAYS) : ''
  return {
    id: String(d._id),
    name: d.name,
    phone: req.auth ? d.phone : undefined,
    village: d.village,
    bloodGroup: d.bloodGroup,
    lastDonated: d.lastDonated,
    nextDate,
    available: d.available,
    canGive: d.available && (!nextDate || nextDate <= todayBD()),
    status: d.status,
    note: allowed(req, 'members.manage') ? d.note : undefined,
  }
}

const duplicate = () => new AppError(409, 'conflict', 'This phone number is already on the donor list', { phone: 'taken' })
const isDuplicate = (err: unknown) => (err as { code?: number })?.code === 11000

export function bloodRouter(jwtSecret: string) {
  const r = Router()
  const base = '/communities/:slug/blood/donors'
  const auth = optionalAuth(jwtSecret)
  const committee = permit('members.manage')

  const find = async (req: Request) => {
    const d = await BloodDonor.findOne({ communityId: req.community!._id, _id: new Types.ObjectId(id.parse(req.params.id)) }).lean<DonorDoc>()
    if (!d) throw notFound('Donor not found')
    return d
  }

  r.get(base, resolveCommunity, auth, async (req, res) => {
    const staff = allowed(req, 'members.manage')
    const list = await BloodDonor.find({ communityId: req.community!._id, ...(staff ? {} : { status: 'active' }) }).sort({ bloodGroup: 1, name: 1 }).lean<DonorDoc[]>()
    res.json(list.map((d) => view(d, req)))
  })

  /** The committee adds a donor straight to the list; anyone else's offer waits for a check. */
  r.post(base, resolveCommunity, auth, publicFormLimit(5), async (req, res) => {
    const body = createBody.parse(req.body)
    const staff = allowed(req, 'members.manage')
    const communityId = req.community!._id
    try {
      const donor = await withActivity(req, async (session) => {
        const [created] = await BloodDonor.create(
          [{ communityId, name: body.name, phone: body.phone, village: body.village ?? '', bloodGroup: body.bloodGroup, lastDonated: body.lastDonated ?? '', available: staff ? (body.available ?? true) : true, note: staff ? (body.note ?? '') : '', status: staff ? 'active' : 'pending' }],
          { session },
        )
        return {
          result: created!,
          activity: { communityId, action: staff ? 'blood.donor_added' : 'blood.donor_offered', actor: actorOf(req), entity: { type: 'donor', id: created!._id, label: created!.name }, after: created!.toObject() },
        }
      })
      res.status(201).json(view(donor.toObject() as DonorDoc, req))
    } catch (err) {
      throw isDuplicate(err) ? duplicate() : err
    }
  })

  /** Adds every active member whose blood group and phone are known and who is not on the list yet. */
  r.post(`${base}/from-members`, resolveCommunity, auth, committee, async (req, res) => {
    const communityId = req.community!._id
    const have = new Set((await BloodDonor.find({ communityId }).select('phone').lean<DonorDoc[]>()).map((d) => d.phone))
    const members = await Member.find({ communityId, status: 'active', bloodGroup: { $in: BLOOD_GROUPS } }).lean<MemberDoc[]>()
    const add = new Map<string, MemberDoc>()
    for (const m of members) {
      const p = m.phone ? normalisePhone(m.phone) : null
      if (p && !have.has(p) && !add.has(p)) add.set(p, m)
    }
    if (add.size) {
      await BloodDonor.insertMany(
        [...add].map(([p, m]) => ({ communityId, name: m.name, phone: p, village: m.village ?? '', bloodGroup: m.bloodGroup, memberId: m._id, status: 'active' })),
        { ordered: false },
      ).catch((err) => {
        if (!isDuplicate(err) && !(err as { writeErrors?: unknown[] }).writeErrors) throw err
      })
      await recordActivity(req, { communityId, action: 'blood.donors_from_members', actor: actorOf(req), meta: { added: add.size } })
    }
    res.json({ added: add.size })
  })

  /** "Gave blood today": they can give again after the gap. */
  r.post(`${base}/:id/donated`, resolveCommunity, auth, committee, async (req, res) => {
    const before = await find(req)
    const today = todayBD()
    const after = await withActivity(req, async (session) => {
      const doc = await BloodDonor.findOneAndUpdate({ communityId: req.community!._id, _id: before._id }, { $set: { lastDonated: today, status: 'active' } }, { new: true, session }).lean<DonorDoc>()
      return { result: doc!, activity: { communityId: req.community!._id, action: 'blood.donated', actor: actorOf(req), entity: { type: 'donor', id: before._id, label: before.name }, before, after: doc } }
    })
    res.json(view(after, req))
  })

  r.patch(`${base}/:id`, resolveCommunity, auth, committee, async (req, res) => {
    const body = updateBody.parse(req.body)
    const before = await find(req)
    const set = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
    try {
      const after = await withActivity(req, async (session) => {
        const doc = await BloodDonor.findOneAndUpdate({ communityId: req.community!._id, _id: before._id }, { $set: set }, { new: true, session, runValidators: true }).lean<DonorDoc>()
        const approving = before.status === 'pending' && doc!.status === 'active'
        return { result: doc!, activity: { communityId: req.community!._id, action: approving ? 'blood.donor_approved' : 'blood.donor_updated', actor: actorOf(req), entity: { type: 'donor', id: before._id, label: doc!.name }, before, after: doc } }
      })
      res.json(view(after, req))
    } catch (err) {
      throw isDuplicate(err) ? duplicate() : err
    }
  })

  r.delete(`${base}/:id`, resolveCommunity, auth, committee, async (req, res) => {
    const before = await find(req)
    await withActivity(req, async (session) => {
      await BloodDonor.deleteOne({ communityId: req.community!._id, _id: before._id }, { session })
      return { result: null, activity: { communityId: req.community!._id, action: 'blood.donor_removed', actor: actorOf(req), entity: { type: 'donor', id: before._id, label: before.name }, before } }
    })
    res.status(204).end()
  })

  return r
}
