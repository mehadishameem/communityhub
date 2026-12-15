import type { Request } from 'express'
import { Types, type ClientSession, type Model } from 'mongoose'
import { actorOf } from '../../middleware/auth.js'
import { forgetCommunity } from '../../middleware/tenant.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { Activity, type ActivityDoc } from '../../models/Activity.js'
import { Community, type CommunityDoc } from '../../models/Community.js'
import { Member, Due } from '../../models/Member.js'
import { Payment, Donation, Pledge, Expense, Campaign, Fund, Notice, Receipt } from '../../models/Money.js'
import { BloodDonor } from '../../models/Blood.js'
import { Membership } from '../../models/Membership.js'
import { actorName, conflict } from '../data/access.js'
import { adjustPledge, reopenDues } from '../data/money.js'
import { ensureCurrentDues, pruneUnpaidDues } from '../data/ledger.js'
import { canonical, redact } from './format.js'
import { withActivity } from './record.js'

/**
 * Undo for the creator: puts back what one change in the history did, as a new change of its own
 * (the original record stays, the history is never rewritten).
 *
 * Each kind of change has its own way back, using the same rules as the screens do (a confirmed
 * payment is reversed, so its months are owed again; money on a promise is moved back, and so on).
 * An undo is refused when the item was changed again later, so a newer change is never lost by
 * accident: undo the newer one first.
 */

type Rec = Record<string, unknown>
interface Ctx {
  req: Request
  a: ActivityDoc
  communityId: Types.ObjectId
  session: ClientSession | undefined
  before: Rec
  after: Rec
  id: Types.ObjectId
}
interface Done {
  before?: unknown
  after?: unknown
  meta?: Rec
  /** Runs after the change is saved (dues refresh, cache). */
  afterwards?: () => Promise<unknown>
}
type Undoer = (c: Ctx) => Promise<Done>

const STAFF = new Set(['owner', 'admin', 'treasurer'])
const same = (x: unknown, y: unknown) => canonical(redact(x ?? null)) === canonical(y ?? null)
const pick = (o: Rec, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]))
const later = () => conflict('This was changed again after that. Undo the newer change first.')
const gone = () => badRequest('This item no longer exists, so this change cannot be undone.')

async function load(model: Model<any>, c: Ctx) {
  const doc = await model.findOne({ communityId: c.communityId, _id: c.id }).session(c.session ?? null).lean<Rec>()
  if (!doc) throw gone()
  return doc
}

/** Sets the given fields back to their old values, if nobody changed them since. */
async function restoreFields(model: Model<any>, c: Ctx, fields: string[], extra: { set?: Rec; unset?: string[] } = {}) {
  const doc = await load(model, c)
  const changed = fields.filter((f) => !same(c.before[f], c.after[f] as unknown) || (c.before[f] === undefined) !== (c.after[f] === undefined))
  if (!changed.length) throw badRequest('This change did not change anything that can be put back.')
  if (changed.some((f) => !same(doc[f], c.after[f]))) throw later()
  const $set: Rec = { ...extra.set }
  const $unset: Rec = Object.fromEntries((extra.unset ?? []).map((f) => [f, 1]))
  for (const f of changed) {
    if (c.before[f] === undefined) $unset[f] = 1
    else $set[f] = c.before[f]
  }
  await model.updateOne({ communityId: c.communityId, _id: c.id }, { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys($unset).length ? { $unset } : {}) }, { session: c.session, runValidators: true })
  return { before: pick(doc, changed), after: pick(c.before, changed), changed }
}

/** Puts a removed record back, with the same id. */
async function recreate(model: Model<any>, c: Ctx, fields: string[]) {
  if (await model.exists({ communityId: c.communityId, _id: c.id }).session(c.session ?? null)) throw badRequest('This item is already back.')
  try {
    await model.create([{ ...pick(c.before, fields), _id: c.id, communityId: c.communityId }], { session: c.session })
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw conflict('Another item with the same details was added since, so this one cannot come back.')
    throw err
  }
  return { after: pick(c.before, fields) }
}

async function removeCreated(model: Model<any>, c: Ctx) {
  const doc = await load(model, c)
  await model.deleteOne({ communityId: c.communityId, _id: c.id }, { session: c.session })
  return { before: doc }
}

const MEMBER = ['name', 'phone', 'village', 'bloodGroup', 'type', 'joinedAt', 'duesSince', 'status', 'memberNo']
const NOTICE = ['title', 'body', 'date', 'pinned']
const CAMPAIGN = ['title', 'description', 'goal', 'endsAt', 'closed', 'fund']
const EXPENSE = ['title', 'date', 'description', 'amount', 'category', 'fund']
const DONOR = ['name', 'phone', 'village', 'bloodGroup', 'lastDonated', 'available', 'status', 'note', 'memberId']
const DONATION = ['donorName', 'phone', 'note', 'txnRef', 'amount', 'fund', 'method', 'date', 'anonymous']

/** Unpaid months added for a member after `since` (they would not exist without the change being undone). */
const dropNewUnpaid = (c: Ctx) => Due.deleteMany({ communityId: c.communityId, memberId: c.id, status: 'due', createdAt: { $gte: c.a.at } }, { session: c.session })

const refreshDues = (c: Ctx) => async () => {
  const community = await Community.findById(c.communityId).lean<CommunityDoc>()
  if (community) await ensureCurrentDues(community, true)
}

async function memberChange(c: Ctx): Promise<Done> {
  const doc = await load(Member, c)
  if (c.after.status === 'active' && c.before.status === 'pending' && (await Payment.exists({ communityId: c.communityId, memberId: c.id }).session(c.session ?? null)))
    throw badRequest('This member has paid since, so they cannot go back. Make them inactive instead.')
  const r = await restoreFields(Member, c, MEMBER)
  const back = (c.before.status as string) ?? doc.status
  if (back !== 'active' || c.before.type === 'supporter') await dropNewUnpaid(c)
  return {
    ...r,
    afterwards: async () => {
      if (typeof c.before.duesSince === 'string' && r.changed.includes('duesSince')) await pruneUnpaidDues(c.communityId, { memberId: c.id, before: c.before.duesSince })
      if (back === 'active') await refreshDues(c)()
    },
  }
}

async function paymentReverse(c: Ctx): Promise<Done> {
  const doc = await load(Payment, c)
  if (doc.status !== 'approved') throw later()
  const months = await reopenDues(c.communityId, doc.dueIds as Types.ObjectId[], c.session)
  const set = { status: 'reversed', reverseReason: 'Undone from the change history', reversedBy: actorName(c.req) }
  const done = await Payment.updateOne({ communityId: c.communityId, _id: c.id, status: 'approved' }, { $set: set }, { session: c.session })
  if (!done.modifiedCount) throw later()
  return { before: { status: 'approved' }, after: set, meta: { months } }
}

async function paymentConfirmAgain(c: Ctx): Promise<Done> {
  const doc = await load(Payment, c)
  if (doc.status !== 'reversed') throw later()
  const dueIds = doc.dueIds as Types.ObjectId[]
  const marked = await Due.updateMany({ communityId: c.communityId, _id: { $in: dueIds }, status: 'due' }, { $set: { status: 'paid' } }, { session: c.session })
  if (marked.modifiedCount !== dueIds.length) throw conflict('Some of these months were paid by another payment since (or were removed), so this payment cannot be confirmed again. Record it again instead.')
  await Payment.updateOne({ communityId: c.communityId, _id: c.id, status: 'reversed' }, { $set: { status: 'approved' }, $unset: { reverseReason: 1, reversedBy: 1 } }, { session: c.session })
  return { before: { status: 'reversed' }, after: { status: 'approved' } }
}

const backToWaiting = (model: Model<any>) => async (c: Ctx): Promise<Done> => {
  const done = await model.updateOne({ communityId: c.communityId, _id: c.id, status: 'rejected' }, { $set: { status: 'submitted' }, $unset: { decidedBy: 1 } }, { session: c.session })
  if (!done.modifiedCount) throw later()
  return { before: { status: 'rejected' }, after: { status: 'submitted' } }
}

async function donationReverse(c: Ctx): Promise<Done> {
  const doc = await load(Donation, c)
  if (doc.status !== 'approved') throw later()
  const set = { status: 'reversed', reverseReason: 'Undone from the change history', reversedBy: actorName(c.req) }
  const done = await Donation.updateOne({ communityId: c.communityId, _id: c.id, status: 'approved' }, { $set: set }, { session: c.session })
  if (!done.modifiedCount) throw later()
  if (doc.pledgeId) await adjustPledge(c.communityId, doc.pledgeId as Types.ObjectId, -(doc.amount as number), c.session)
  return { before: { status: 'approved' }, after: set }
}

async function donationConfirmAgain(c: Ctx): Promise<Done> {
  const doc = await load(Donation, c)
  if (doc.status !== 'reversed') throw later()
  await Donation.updateOne({ communityId: c.communityId, _id: c.id, status: 'reversed' }, { $set: { status: 'approved' }, $unset: { reverseReason: 1, reversedBy: 1 } }, { session: c.session })
  if (doc.pledgeId) await adjustPledge(c.communityId, doc.pledgeId as Types.ObjectId, doc.amount as number, c.session)
  return { before: { status: 'reversed' }, after: { status: 'approved' } }
}

async function donationEdit(c: Ctx): Promise<Done> {
  const doc = await load(Donation, c)
  const r = await restoreFields(Donation, c, DONATION)
  if (r.changed.includes('amount') && doc.pledgeId && doc.status === 'approved')
    await adjustPledge(c.communityId, doc.pledgeId as Types.ObjectId, (c.before.amount as number) - (doc.amount as number), c.session)
  return r
}

async function fundInUse(c: Ctx, key: string) {
  const used = await Promise.all([Payment, Donation, Expense, Pledge, Campaign].map((m) => (m as Model<any>).exists({ communityId: c.communityId, fund: key }).session(c.session ?? null)))
  return used.some(Boolean)
}

const UNDO: Record<string, Undoer> = {
  // Members
  'member.created': async (c) => {
    if (await Payment.exists({ communityId: c.communityId, memberId: c.id }).session(c.session ?? null)) throw badRequest('This member has payments now. Only deleting the member can remove them.')
    if (await Membership.exists({ communityId: c.communityId, memberId: c.id }).session(c.session ?? null)) throw badRequest('This member has a login now. Only deleting the member can remove them.')
    await Due.deleteMany({ communityId: c.communityId, memberId: c.id }, { session: c.session })
    await BloodDonor.updateMany({ communityId: c.communityId, memberId: c.id }, { $unset: { memberId: 1 } }, { session: c.session })
    return removeCreated(Member, c)
  },
  'member.updated': memberChange,
  'member.deactivated': memberChange,
  'member.approved': memberChange,
  'member.join_denied': (c) => recreate(Member, c, MEMBER),

  // Monthly dues
  'payment.recorded': paymentReverse,
  'payment.approved': paymentReverse,
  'payment.rejected': backToWaiting(Payment),
  'payment.reversed': paymentConfirmAgain,
  'payment.updated': (c) => restoreFields(Payment, c, ['method', 'txnRef', 'paidAt', 'fund']),
  'due.waived': async (c) => restoreFields(Due, c, ['status', 'note']),
  'due.unwaived': async (c) => {
    const doc = await load(Due, c)
    if (doc.status === 'paid') throw later()
    return restoreFields(Due, c, ['status', 'note'])
  },
  'due.amount_changed': async (c) => {
    const doc = await load(Due, c)
    if (doc.status !== 'due') throw later()
    return restoreFields(Due, c, ['amount', 'note'])
  },

  // Gifts and promises
  'donation.recorded': donationReverse,
  'donation.approved': donationReverse,
  'donation.rejected': backToWaiting(Donation),
  'donation.reversed': donationConfirmAgain,
  'donation.updated': donationEdit,
  'pledge.created': async (c) => {
    const doc = await load(Pledge, c)
    if ((doc.paid as number) > 0 || (await Donation.exists({ communityId: c.communityId, pledgeId: c.id }).session(c.session ?? null))) throw badRequest('Money has come in on this promise since. Cancel it instead.')
    return removeCreated(Pledge, c)
  },
  'pledge.cancelled': (c) => restoreFields(Pledge, c, ['status']),

  // Expenses
  'expense.created': async (c) => {
    const r = await removeCreated(Expense, c)
    await Receipt.deleteMany({ communityId: c.communityId, expenseId: c.id }, { session: c.session })
    return r
  },
  'expense.updated': (c) => restoreFields(Expense, c, EXPENSE),

  // Funds, appeals, notices
  'fund.created': async (c) => {
    const doc = await load(Fund, c)
    if (await fundInUse(c, doc.key as string)) throw badRequest('This fund has money records or appeals now, so it cannot be removed.')
    return removeCreated(Fund, c)
  },
  'fund.renamed': (c) => restoreFields(Fund, c, ['name']),
  'fund.deleted': (c) => recreate(Fund, c, ['key', 'name']),
  'campaign.created': async (c) => {
    if ((await Donation.exists({ communityId: c.communityId, campaignId: c.id }).session(c.session ?? null)) || (await Pledge.exists({ communityId: c.communityId, campaignId: c.id }).session(c.session ?? null)))
      throw badRequest('This appeal has gifts or promises now. Close it instead.')
    return removeCreated(Campaign, c)
  },
  'campaign.updated': (c) => restoreFields(Campaign, c, CAMPAIGN),
  'campaign.closed': (c) => restoreFields(Campaign, c, CAMPAIGN),
  'campaign.reopened': (c) => restoreFields(Campaign, c, CAMPAIGN),
  'notice.created': (c) => removeCreated(Notice, c),
  'notice.updated': (c) => restoreFields(Notice, c, NOTICE),
  'notice.deleted': (c) => recreate(Notice, c, NOTICE),

  // Settings and the home page
  'settings.updated': async (c) => settingsBack(c),
  'content.home_updated': async (c) => settingsBack(c),

  // Blood donors
  'blood.donor_added': (c) => removeCreated(BloodDonor, c),
  'blood.donor_updated': (c) => restoreFields(BloodDonor, c, DONOR),
  'blood.donor_approved': (c) => restoreFields(BloodDonor, c, DONOR),
  'blood.donated': (c) => restoreFields(BloodDonor, c, DONOR),
  'blood.donor_removed': (c) => recreate(BloodDonor, c, DONOR),

  // Team
  'team.role_changed': (c) => restoreFields(Membership, c, ['role']),
  'team.removed': async (c) => {
    const doc = await load(Membership, c)
    if (doc.status !== 'removed') throw later()
    const status = c.before.status === 'active' ? 'active' : 'invited'
    await Membership.updateOne({ communityId: c.communityId, _id: c.id }, { $set: { status, role: c.before.role }, $unset: { removedAt: 1 } }, { session: c.session })
    return { before: { status: 'removed' }, after: { status, role: c.before.role } }
  },
  'team.invited': async (c) => {
    const doc = await load(Membership, c)
    if (doc.status !== 'invited') throw badRequest('This person has joined since. Remove them from the team instead.')
    await Membership.updateOne({ communityId: c.communityId, _id: c.id }, { $set: { status: 'removed', removedAt: new Date() }, $unset: { inviteHash: 1, inviteExpiresAt: 1, invitePurpose: 1 } }, { session: c.session })
    return { before: { status: 'invited' }, after: { status: 'removed' } }
  },
}

/** Settings: every part that was changed goes back, except the logo (only its fingerprint is kept). */
async function settingsBack(c: Ctx): Promise<Done> {
  const fields = Object.keys(c.before).filter((f) => f !== 'logoUrl' && f !== 'slug')
  c.id = c.communityId
  const doc = await Community.findById(c.communityId).session(c.session ?? null).lean<Rec>()
  if (!doc) throw gone()
  const changed = fields.filter((f) => !same(c.before[f], c.after[f]))
  if (!changed.length) throw badRequest('Only the logo changed. Upload the old logo again in Settings.')
  if (changed.some((f) => !same(doc[f], c.after[f]))) throw later()
  const $set: Rec = {}
  const $unset: Rec = {}
  for (const f of changed) {
    if (c.before[f] === undefined || c.before[f] === null) $unset[f] = 1
    else $set[f] = c.before[f]
  }
  await Community.updateOne({ _id: c.communityId }, { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys($unset).length ? { $unset } : {}) }, { session: c.session, runValidators: true })
  return {
    before: pick(doc, changed),
    after: pick(c.before, changed),
    afterwards: async () => {
      forgetCommunity(doc.slug as string)
      const community = await Community.findById(c.communityId).lean<CommunityDoc>()
      if (!community) return
      if (changed.includes('duesFrom') && community.duesFrom) await pruneUnpaidDues(c.communityId, { before: `${community.duesFrom}-01` })
      if (changed.includes('monthlyDue') || changed.includes('duesFrom')) await ensureCurrentDues(community, true)
    },
  }
}

/** Can this record be undone, judging by the record alone? (The undo itself checks the item too.) */
export const canUndo = (a: Pick<ActivityDoc, 'action' | 'actor' | 'entity'>) => Boolean(UNDO[a.action] && a.entity?.id && STAFF.has(a.actor?.role ?? ''))

/** Undo one record. The caller checks that the person is the creator. */
export async function undoActivity(req: Request, activityId: string) {
  const communityId = req.community!._id
  const a = await Activity.findOne({ communityId, _id: activityId }).lean<ActivityDoc>()
  if (!a) throw notFound('Record not found')
  if (!canUndo(a)) throw badRequest('This kind of change cannot be undone.')
  const post: { run?: Done['afterwards'] } = {}
  await withActivity(req, async (session) => {
    if (await Activity.exists({ communityId, 'meta.undoOf': String(a._id) }).session(session ?? null)) throw badRequest('This change was already undone.')
    const c: Ctx = { req, a, communityId, session, before: (a.before ?? {}) as Rec, after: (a.after ?? {}) as Rec, id: a.entity!.id as Types.ObjectId }
    const done = await UNDO[a.action]!(c)
    post.run = done.afterwards
    return {
      result: null,
      activity: {
        communityId,
        action: `${a.action}.undone`,
        actor: actorOf(req),
        entity: { type: a.entity!.type!, id: a.entity!.id as Types.ObjectId, label: a.entity!.label ?? undefined },
        before: done.before,
        after: done.after,
        meta: { undoOf: String(a._id), undoSeq: a.seq, undoneAt: a.at, undoneBy: a.actor?.name, ...done.meta },
      },
    }
  })
  if (post.run) await post.run()
}

/** Which of these records were already undone (their ids). */
export async function undoneIds(communityId: Types.ObjectId, ids: Types.ObjectId[]) {
  if (!ids.length) return new Set<string>()
  const rows = await Activity.find({ communityId, 'meta.undoOf': { $in: ids.map(String) } }).select('meta.undoOf').lean<{ meta?: { undoOf?: string } }[]>()
  return new Set(rows.map((r) => r.meta?.undoOf).filter(Boolean) as string[])
}
