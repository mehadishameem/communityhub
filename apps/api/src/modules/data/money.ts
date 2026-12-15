import express, { Router } from 'express'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { Types, type ClientSession } from 'mongoose'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, permit } from '../../middleware/auth.js'
import { AppError, badRequest, forbidden, notFound } from '../../lib/errors.js'
import { fileStore } from '../../lib/files.js'
import { DAY_RE, thisMonthBD, todayBD } from '../../lib/dates.js'
import { toClient } from '../../lib/clientJson.js'
import { normalisePhone } from '../../lib/identity.js'
import { Member, Due, type MemberDoc } from '../../models/Member.js'
import { Payment, Donation, Pledge, Expense, Campaign, Receipt, type PledgeDoc, type CampaignDoc, type ReceiptDoc, type ExpenseDoc } from '../../models/Money.js'
import { withActivity } from '../activity/record.js'
import { actorName, allowed, conflict, isStaff, mustLogIn, optionalAuth, ownMemberId, publicFormLimit, visibleTo } from './access.js'
import { checkFund, ensureCurrentDues } from './ledger.js'

const id = z.string().refine(Types.ObjectId.isValid, 'invalid id')
const oid = (v: string) => new Types.ObjectId(v)
/** Whole poisha, up to 10 crore taka. */
const amount = z.number().int('Amount must be whole poisha').positive('Amount is required').max(10_000_000_000)
const day = z.string().regex(DAY_RE, 'Use a date like 2026-12-31')
/** Cash, mobile banking (bKash, Nagad, Rocket...) or bank. Older names are still accepted. */
const method = z.enum(['cash', 'mobile', 'bank', 'bkash', 'nagad']).transform((m) => (m === 'bkash' || m === 'nagad' ? 'mobile' : m))
const text = (max: number) => z.string().trim().max(max)
const optionalId = z.union([id, z.literal('')]).optional().transform((v) => v || undefined)
const phone = text(20).optional().transform((v, ctx) => {
  if (!v) return undefined
  const p = normalisePhone(v)
  if (!p) ctx.addIssue({ code: 'custom', message: 'Enter an 11-digit mobile number' })
  return p ?? undefined
})
const ANONYMOUS = 'নাম প্রকাশে অনিচ্ছুক'

/** A reason is required when taking money back, so the record explains itself. */
const reasonText = z.string().trim().min(3, 'Write why (at least a few words)').max(300)
const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`
const nowYm = () => { const t = thisMonthBD(); return ym(t.year, t.month) }

/** Moves a promise's paid amount when a gift against it is changed or reversed. */
async function adjustPledge(communityId: Types.ObjectId, pledgeId: Types.ObjectId, delta: number, session: ClientSession | undefined) {
  const p = await Pledge.findOne({ communityId, _id: pledgeId }).session(session ?? null)
  if (!p) return
  const paid = p.paid + delta
  if (paid < 0) throw badRequest('The promise would go below zero')
  if (paid > p.amount) throw badRequest('More than the promised amount', { amount: 'too_much' })
  const status = p.status === 'cancelled' ? 'cancelled' : paid >= p.amount ? 'paid' : paid > 0 ? 'partial' : 'pending'
  const done = await Pledge.updateOne({ communityId, _id: p._id, paid: p.paid }, { $set: { paid, status } }, { session })
  if (!done.modifiedCount && delta !== 0) throw conflict('This promise changed just now. Please try again.')
}

/** Someone reporting their own mobile payment must give the transaction ID, so a treasurer can check it. */
const needsTxn = (m: string | undefined, txnRef: string | undefined) => (m === 'mobile' || m === 'bkash' || m === 'nagad') && !txnRef?.trim()

/** An open appeal, or a clear error. Its fund decides where the money goes. */
async function openCampaign(communityId: Types.ObjectId, campaignId: string | undefined) {
  if (!campaignId) return undefined
  const c = await Campaign.findOne({ communityId, _id: oid(campaignId) }).lean<CampaignDoc>()
  if (!c) throw badRequest('That appeal does not exist', { campaignId: 'invalid' })
  if (c.closed || c.endsAt < todayBD()) throw badRequest('This appeal has ended', { campaignId: 'closed' })
  return c
}

const memberLabel = (m: { name: string; memberNo?: string } | null | undefined) => (m ? (m.memberNo ? `${m.name} (${m.memberNo})` : m.name) : undefined)

/** What visitors see of a gift or promise: no phone numbers or transaction IDs. */
/**
 * What visitors and ordinary members see of a gift or promise: no phone, transaction ID, private
 * note or who handled it. An anonymous gift also drops its member link, which would otherwise
 * give the name away through the public member list.
 */
const publicGift = (d: Record<string, unknown>) => {
  const { phone, txnRef, recordedBy, decidedBy, note, memberId, ...rest } = toClient(d) as Record<string, unknown>
  void phone
  void txnRef
  void recordedBy
  void decidedBy
  void note
  return rest.anonymous ? rest : { ...rest, ...(memberId ? { memberId } : {}) }
}

export function moneyRouter(jwtSecret: string) {
  const r = Router()
  const base = '/communities/:slug'
  const auth = optionalAuth(jwtSecret)

  // ---------------- Monthly dues payments ----------------

  const paymentsQuery = z.object({ status: z.enum(['submitted', 'approved', 'rejected', 'reversed']).optional(), memberId: id.optional() })

  // Treasurers see all payments; a member sees only their own.
  r.get(`${base}/payments`, resolveCommunity, auth, mustLogIn, async (req, res) => {
    const q = paymentsQuery.parse(req.query)
    const filter: Record<string, unknown> = { communityId: req.community!._id }
    if (q.status) filter.status = q.status
    if (isStaff(req)) {
      if (q.memberId) filter.memberId = oid(q.memberId)
    } else {
      const mine = ownMemberId(req)
      if (!mine) return res.json([])
      filter.memberId = oid(mine)
    }
    const list = await Payment.find(filter).sort({ paidAt: -1, _id: -1 }).limit(1000).lean()
    res.json(list.map((p) => toClient(p as never)))
  })

  const paymentBody = z.object({
    memberId: id,
    dueIds: z.array(id).min(1, 'Choose at least one month').max(60),
    method: method.default('cash'),
    txnRef: text(60).default(''),
    /** Left out: the community's dues fund (Settings), else the general fund. */
    fund: text(40).optional(),
    paidAt: day.optional(),
    /** A member reporting their own payment: waits for a treasurer. */
    asMember: z.boolean().optional(),
  })

  r.post(`${base}/payments`, resolveCommunity, auth, mustLogIn, async (req, res) => {
    const body = paymentBody.parse(req.body)
    const communityId = req.community!._id
    const treasurer = allowed(req, 'payments.record') && !body.asMember
    if (!treasurer && body.memberId !== ownMemberId(req)) throw forbidden('You can only report your own payments')
    if (!treasurer && needsTxn(body.method, body.txnRef)) throw badRequest('Transaction ID is required for mobile payments', { txnRef: 'required' })
    const fund = body.fund ?? req.community!.duesFund ?? 'general'
    await checkFund(communityId, fund)
    const status = treasurer ? 'approved' : 'submitted'

    const payment = await withActivity(req, async (session) => {
      const member = await Member.findOne({ communityId, _id: oid(body.memberId) }).session(session ?? null).lean<MemberDoc>()
      if (!member) throw badRequest('Member not found', { memberId: 'invalid' })
      const dues = await Due.find({ communityId, memberId: member._id, _id: { $in: body.dueIds.map(oid) }, status: 'due' }).session(session ?? null).lean()
      if (!dues.length) throw badRequest('Those months are already paid', { dueIds: 'paid' })
      if (status === 'approved') {
        const marked = await Due.updateMany({ communityId, _id: { $in: dues.map((d) => d._id) }, status: 'due' }, { $set: { status: 'paid' } }, { session })
        if (marked.modifiedCount !== dues.length) throw conflict('Some of these months were paid at the same moment. Please check and try again.')
      }
      const [created] = await Payment.create(
        [
          {
            communityId,
            memberId: member._id,
            dueIds: dues.map((d) => d._id),
            amount: dues.reduce((s, d) => s + d.amount, 0),
            method: body.method,
            txnRef: body.txnRef,
            status,
            fund,
            paidAt: body.paidAt ?? todayBD(),
            recordedBy: actorName(req),
          },
        ],
        { session },
      )
      return {
        result: created!,
        activity: {
          communityId,
          action: status === 'approved' ? 'payment.recorded' : 'payment.submitted',
          actor: actorOf(req),
          entity: { type: 'payment', id: created!._id, label: memberLabel(member) },
          after: created!.toObject(),
          meta: { months: dues.map((d) => `${d.year}-${String(d.month).padStart(2, '0')}`) },
        },
      }
    })
    res.status(201).json(payment.toJSON())
  })

  r.post(`${base}/payments/:id/:action`, resolveCommunity, auth, permit('payments.approve'), async (req, res) => {
    const paymentId = id.parse(req.params.id)
    const action = z.enum(['approve', 'reject', 'reverse']).parse(req.params.action)
    const reason = (action === 'reverse' ? reasonText : text(300).optional()).parse(req.body?.reason)
    const communityId = req.community!._id
    const updated = await withActivity(req, async (session) => {
      const before = await Payment.findOne({ communityId, _id: oid(paymentId) }).session(session ?? null)
      if (!before) throw notFound('Payment not found')
      if (action === 'reverse') {
        if (before.status !== 'approved') throw badRequest('Only a confirmed payment can be reversed')
      } else if (before.status !== 'submitted') throw badRequest('Payment is not waiting for approval')
      if (action === 'approve') {
        const marked = await Due.updateMany({ communityId, _id: { $in: before.dueIds }, status: 'due' }, { $set: { status: 'paid' } }, { session })
        if (marked.modifiedCount !== before.dueIds.length) throw conflict('Some of these months are already paid by another payment. Reject this one instead.')
      }
      let reopened: string[] = []
      if (action === 'reverse') {
        // The months it paid are owed again. Months added only because of this advance payment are removed.
        const dues = await Due.find({ communityId, _id: { $in: before.dueIds } }).session(session ?? null).lean()
        reopened = dues.map((d) => ym(d.year, d.month))
        const future = dues.filter((d) => d.advance && ym(d.year, d.month) > nowYm()).map((d) => d._id)
        if (future.length) await Due.deleteMany({ communityId, _id: { $in: future }, status: 'paid' }, { session })
        await Due.updateMany({ communityId, _id: { $in: before.dueIds }, status: 'paid' }, { $set: { status: 'due' } }, { session })
      }
      const next = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'reversed'
      const set: Record<string, unknown> = action === 'reverse' ? { status: next, reverseReason: reason, reversedBy: actorName(req) } : { status: next, decidedBy: actorName(req) }
      const after = await Payment.findOneAndUpdate({ communityId, _id: before._id, status: before.status }, { $set: set }, { new: true, session })
      if (!after) throw conflict('Someone else changed this payment just now')
      const member = await Member.findOne({ communityId, _id: before.memberId }).session(session ?? null).lean<MemberDoc>()
      return {
        result: after,
        activity: {
          communityId,
          action: `payment.${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'reversed'}`,
          actor: actorOf(req),
          entity: { type: 'payment', id: after._id, label: memberLabel(member) },
          before: before.toObject(),
          after: after.toObject(),
          reason,
          ...(reopened.length ? { meta: { months: reopened } } : {}),
        },
      }
    })
    res.json(updated.toJSON())
  })

  // The creator can delete a payment record outright. A confirmed one first gives its months back
  // (they are owed again), exactly as a reversal would. The deleted record stays in the change history.
  r.delete(`${base}/payments/:id`, resolveCommunity, auth, permit('payments.approve'), async (req, res) => {
    if (req.auth!.role !== 'owner') throw forbidden('Only the creator can delete a payment')
    const paymentId = id.parse(req.params.id)
    const communityId = req.community!._id
    await withActivity(req, async (session) => {
      const before = await Payment.findOne({ communityId, _id: oid(paymentId) }).session(session ?? null)
      if (!before) throw notFound('Payment not found')
      let reopened: string[] = []
      if (before.status === 'approved') {
        const dues = await Due.find({ communityId, _id: { $in: before.dueIds } }).session(session ?? null).lean()
        reopened = dues.map((d) => ym(d.year, d.month))
        const future = dues.filter((d) => d.advance && ym(d.year, d.month) > nowYm()).map((d) => d._id)
        if (future.length) await Due.deleteMany({ communityId, _id: { $in: future }, status: 'paid' }, { session })
        await Due.updateMany({ communityId, _id: { $in: before.dueIds }, status: 'paid' }, { $set: { status: 'due' } }, { session })
      }
      const gone = await Payment.deleteOne({ communityId, _id: before._id, status: before.status }, { session })
      if (gone.deletedCount !== 1) throw conflict('Someone else changed this payment just now')
      const member = await Member.findOne({ communityId, _id: before.memberId }).session(session ?? null).lean<MemberDoc>()
      return {
        result: null,
        activity: { communityId, action: 'payment.deleted', actor: actorOf(req), entity: { type: 'payment', id: before._id, label: memberLabel(member) }, before: before.toObject(), ...(reopened.length ? { meta: { months: reopened } } : {}) },
      }
    })
    res.json({ ok: true })
  })

  const paymentEdit = z
    .object({ method: method.optional(), txnRef: text(60).optional(), paidAt: day.optional(), fund: text(40).optional(), reason: text(300).optional() })
    .strict()

  /**
   * Fixes the details of a payment: how it was paid, the transaction ID, the date, or the fund.
   * The member and the months cannot change here: reverse it and record it again, so the record
   * shows what happened.
   */
  r.patch(`${base}/payments/:id`, resolveCommunity, auth, permit('payments.approve'), async (req, res) => {
    const paymentId = id.parse(req.params.id)
    const { reason, ...body } = paymentEdit.parse(req.body ?? {})
    const communityId = req.community!._id
    if (body.fund) await checkFund(communityId, body.fund)
    const updated = await withActivity(req, async (session) => {
      const before = await Payment.findOne({ communityId, _id: oid(paymentId) }).session(session ?? null)
      if (!before) throw notFound('Payment not found')
      if (before.status === 'rejected' || before.status === 'reversed') throw badRequest('A rejected or reversed payment cannot be changed')
      const set = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
      if (!Object.keys(set).length) throw badRequest('Nothing to change')
      const after = await Payment.findOneAndUpdate({ communityId, _id: before._id, status: before.status }, { $set: set }, { new: true, session, runValidators: true })
      if (!after) throw conflict('Someone else changed this payment just now')
      const member = await Member.findOne({ communityId, _id: before.memberId }).session(session ?? null).lean<MemberDoc>()
      return {
        result: after,
        activity: { communityId, action: 'payment.updated', actor: actorOf(req), entity: { type: 'payment', id: after._id, label: memberLabel(member) }, before: before.toObject(), after: after.toObject(), reason },
      }
    })
    res.json(updated.toJSON())
  })

  // ---------------- Single months ----------------

  /** Waive a month (the member is excused), bring a waived month back, or change one unpaid month's amount. */
  const dueEdit = z.discriminatedUnion('action', [
    z.object({ action: z.literal('waive'), reason: reasonText }),
    z.object({ action: z.literal('unwaive'), reason: text(300).optional() }),
    z.object({ action: z.literal('amount'), amount: z.number().int().min(0).max(10_000_000_000), reason: reasonText }),
  ])

  r.post(`${base}/dues/:id/edit`, resolveCommunity, auth, permit('payments.approve'), async (req, res) => {
    const dueId = id.parse(req.params.id)
    const body = dueEdit.parse(req.body ?? {})
    const communityId = req.community!._id
    const updated = await withActivity(req, async (session) => {
      const before = await Due.findOne({ communityId, _id: oid(dueId) }).session(session ?? null)
      if (!before) throw notFound('Month not found')
      if (before.status === 'paid') throw badRequest('This month is paid. Reverse the payment first if it was wrong.')
      if (body.action === 'unwaive' && before.status !== 'waived') throw badRequest('This month is not waived')
      if (body.action !== 'unwaive' && before.status !== 'due') throw badRequest('This month is already waived')
      if (body.action === 'waive' || body.action === 'amount') {
        const held = await Payment.exists({ communityId, status: 'submitted', dueIds: before._id }).session(session ?? null)
        if (held) throw badRequest('A payment for this month is waiting for approval. Approve or reject it first.')
      }
      const set: Record<string, unknown> =
        body.action === 'waive' ? { status: 'waived', note: body.reason } : body.action === 'unwaive' ? { status: 'due', note: body.reason ?? '' } : { amount: body.amount, note: body.reason }
      const after = await Due.findOneAndUpdate({ communityId, _id: before._id, status: before.status }, { $set: set }, { new: true, session })
      if (!after) throw conflict('Someone else changed this month just now')
      const member = await Member.findOne({ communityId, _id: before.memberId }).session(session ?? null).lean<MemberDoc>()
      return {
        result: after,
        activity: {
          communityId,
          action: body.action === 'waive' ? 'due.waived' : body.action === 'unwaive' ? 'due.unwaived' : 'due.amount_changed',
          actor: actorOf(req),
          entity: { type: 'due', id: after._id, label: `${memberLabel(member) ?? ''} ${ym(after.year, after.month)}`.trim() },
          before: before.toObject(),
          after: after.toObject(),
          reason: body.reason,
        },
      }
    })
    res.json(updated.toJSON())
  })

  const advanceBody = z.object({
    memberId: id,
    months: z.number().int().min(1, 'At least one month').max(24, 'At most 24 months ahead'),
    method: method.default('cash'),
    txnRef: text(60).default(''),
    fund: text(40).optional(),
    paidAt: day.optional(),
  })

  /**
   * Money paid ahead: adds the next months after the member's last month and records them paid,
   * in one step, so no unpaid future months are left lying around.
   */
  r.post(`${base}/dues/advance`, resolveCommunity, auth, permit('payments.record'), async (req, res) => {
    const body = advanceBody.parse(req.body)
    const community = req.community!
    const communityId = community._id
    const monthlyDue = community.monthlyDue ?? 0
    if (monthlyDue <= 0) throw badRequest('Set a monthly amount in Settings first')
    const fund = body.fund ?? community.duesFund ?? 'general'
    await checkFund(communityId, fund)
    await ensureCurrentDues(community)
    const payment = await withActivity(req, async (session) => {
      const member = await Member.findOne({ communityId, _id: oid(body.memberId) }).session(session ?? null).lean<MemberDoc>()
      if (!member) throw badRequest('Member not found', { memberId: 'invalid' })
      if (member.type !== 'permanent' || member.status !== 'active') throw badRequest('Only active permanent members pay monthly dues', { memberId: 'not_permanent' })
      const owing = await Due.countDocuments({ communityId, memberId: member._id, status: 'due' }).session(session ?? null)
      if (owing) throw badRequest('This member still owes earlier months. Collect those first.', { months: 'arrears' })
      const last = await Due.findOne({ communityId, memberId: member._id }).sort({ year: -1, month: -1 }).session(session ?? null).lean()
      let { year: y, month: m } = thisMonthBD()
      if (last && ym(last.year, last.month) >= ym(y, m)) ({ year: y, month: m } = last)
      const months: { year: number; month: number }[] = []
      for (let i = 0; i < body.months; i++) {
        if (m === 12) {
          y += 1
          m = 1
        } else m += 1
        months.push({ year: y, month: m })
      }
      const created = await Due.insertMany(
        months.map((x) => ({ communityId, memberId: member._id, ...x, amount: monthlyDue, status: 'paid', advance: true })),
        { session },
      )
      const [pay] = await Payment.create(
        [
          {
            communityId,
            memberId: member._id,
            dueIds: created.map((d) => d._id),
            amount: monthlyDue * months.length,
            method: body.method,
            txnRef: body.txnRef,
            status: 'approved',
            fund,
            paidAt: body.paidAt ?? todayBD(),
            recordedBy: actorName(req),
          },
        ],
        { session },
      )
      return {
        result: pay!,
        activity: {
          communityId,
          action: 'payment.recorded',
          actor: actorOf(req),
          entity: { type: 'payment', id: pay!._id, label: memberLabel(member) },
          after: pay!.toObject(),
          meta: { months: months.map((x) => ym(x.year, x.month)), advance: true },
        },
      }
    })
    res.status(201).json(payment.toJSON())
  })

  // ---------------- One-time gifts ----------------

  // Visitors and members see confirmed gifts without phone numbers; treasurers see everything.
  r.get(`${base}/donations`, resolveCommunity, auth, visibleTo('contributions'), async (req, res) => {
    const staff = isStaff(req)
    const filter: Record<string, unknown> = { communityId: req.community!._id }
    if (!staff) filter.status = 'approved'
    const list = await Donation.find(filter).sort({ date: -1, _id: -1 }).limit(2000).lean()
    res.json(list.map((d) => (staff ? toClient(d as never) : publicGift(d as never))))
  })

  const donationBody = z.object({
    donorName: text(100).optional(),
    memberId: optionalId,
    phone,
    note: text(500).optional(),
    txnRef: text(60).optional(),
    amount,
    campaignId: optionalId,
    fund: text(40).default('general'),
    method: method.default('mobile'),
    date: day.optional(),
    anonymous: z.boolean().optional(),
  })

  // A treasurer's entry counts straight away. A gift reported on the public site (or by a member)
  // waits for a treasurer to check the transaction ID.
  r.post(`${base}/donations`, resolveCommunity, auth, publicFormLimit(10), async (req, res) => {
    const body = donationBody.parse(req.body)
    const communityId = req.community!._id
    const treasurer = allowed(req, 'payments.record')
    if (!treasurer && needsTxn(body.method, body.txnRef)) throw badRequest('Transaction ID is required for mobile payments', { txnRef: 'required' })
    if (!treasurer && body.memberId && body.memberId !== ownMemberId(req)) body.memberId = undefined
    const campaign = await openCampaign(communityId, body.campaignId)
    const fund = campaign?.fund ?? body.fund
    await checkFund(communityId, fund)

    const donation = await withActivity(req, async (session) => {
      const member = body.memberId ? await Member.findOne({ communityId, _id: oid(body.memberId) }).session(session ?? null).lean<MemberDoc>() : null
      const donorName = body.anonymous ? ANONYMOUS : (member?.name ?? (body.donorName || ANONYMOUS))
      const [created] = await Donation.create(
        [
          {
            communityId,
            donorName,
            memberId: member?._id,
            phone: body.phone,
            note: body.note,
            txnRef: body.txnRef,
            amount: body.amount,
            campaignId: campaign?._id,
            fund,
            method: body.method,
            date: body.date ?? todayBD(),
            anonymous: !!body.anonymous,
            status: treasurer ? 'approved' : 'submitted',
            recordedBy: actorName(req),
          },
        ],
        { session },
      )
      return {
        result: created!,
        activity: {
          communityId,
          action: treasurer ? 'donation.recorded' : 'donation.submitted',
          actor: actorOf(req),
          entity: { type: 'donation', id: created!._id, label: donorName },
          after: created!.toObject(),
        },
      }
    })
    res.status(201).json(donation.toJSON())
  })

  r.post(`${base}/donations/:id/:action`, resolveCommunity, auth, permit('payments.approve'), async (req, res) => {
    const donationId = id.parse(req.params.id)
    const action = z.enum(['approve', 'reject', 'reverse']).parse(req.params.action)
    const reason = (action === 'reverse' ? reasonText : text(300).optional()).parse(req.body?.reason)
    const communityId = req.community!._id
    const updated = await withActivity(req, async (session) => {
      const before = await Donation.findOne({ communityId, _id: oid(donationId) }).session(session ?? null)
      if (!before) throw notFound('Gift not found')
      if (action === 'reverse') {
        if (before.status !== 'approved') throw badRequest('Only a confirmed gift can be reversed')
      } else if (before.status !== 'submitted') throw badRequest('This gift is not waiting for a check')
      const next = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'reversed'
      const set: Record<string, unknown> = action === 'reverse' ? { status: next, reverseReason: reason, reversedBy: actorName(req) } : { status: next, decidedBy: actorName(req) }
      const after = await Donation.findOneAndUpdate({ communityId, _id: before._id, status: before.status }, { $set: set }, { new: true, session })
      if (!after) throw conflict('Someone else changed this gift just now')
      // Money taken back from a promise: the promise is owed again.
      if (action === 'reverse' && before.pledgeId) await adjustPledge(communityId, before.pledgeId, -before.amount, session)
      return {
        result: after,
        activity: {
          communityId,
          action: `donation.${next}`,
          actor: actorOf(req),
          entity: { type: 'donation', id: after._id, label: after.donorName },
          before: before.toObject(),
          after: after.toObject(),
          reason,
        },
      }
    })
    res.json(updated.toJSON())
  })

  // The creator can delete a gift record outright. Money from a confirmed gift towards a promise is
  // taken off that promise again. The deleted record stays in the change history.
  r.delete(`${base}/donations/:id`, resolveCommunity, auth, permit('payments.approve'), async (req, res) => {
    if (req.auth!.role !== 'owner') throw forbidden('Only the creator can delete a gift')
    const donationId = id.parse(req.params.id)
    const communityId = req.community!._id
    await withActivity(req, async (session) => {
      const before = await Donation.findOne({ communityId, _id: oid(donationId) }).session(session ?? null)
      if (!before) throw notFound('Gift not found')
      if (before.status === 'approved' && before.pledgeId) await adjustPledge(communityId, before.pledgeId, -before.amount, session)
      const gone = await Donation.deleteOne({ communityId, _id: before._id, status: before.status }, { session })
      if (gone.deletedCount !== 1) throw conflict('Someone else changed this gift just now')
      return {
        result: null,
        activity: { communityId, action: 'donation.deleted', actor: actorOf(req), entity: { type: 'donation', id: before._id, label: before.donorName }, before: before.toObject() },
      }
    })
    res.json({ ok: true })
  })

  const donationEdit = z
    .object({
      donorName: text(100).optional(),
      phone,
      note: text(500).optional(),
      txnRef: text(60).optional(),
      amount: amount.optional(),
      fund: text(40).optional(),
      method: method.optional(),
      date: day.optional(),
      anonymous: z.boolean().optional(),
      reason: text(300).optional(),
    })
    .strict()

  /** Fixes a gift's details. Every change is kept in the activity log with the old and new values. */
  r.patch(`${base}/donations/:id`, resolveCommunity, auth, permit('payments.approve'), async (req, res) => {
    const donationId = id.parse(req.params.id)
    const { reason, ...body } = donationEdit.parse(req.body ?? {})
    const communityId = req.community!._id
    if (body.fund) await checkFund(communityId, body.fund)
    const updated = await withActivity(req, async (session) => {
      const before = await Donation.findOne({ communityId, _id: oid(donationId) }).session(session ?? null)
      if (!before) throw notFound('Gift not found')
      if (before.status === 'rejected' || before.status === 'reversed') throw badRequest('A rejected or reversed gift cannot be changed')
      const set: Record<string, unknown> = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
      if (set.fund && before.campaignId && set.fund !== before.fund) throw badRequest('A gift to an appeal stays in the appeal\'s fund', { fund: 'campaign' })
      if (body.anonymous === true) set.donorName = ANONYMOUS
      else if (body.anonymous === false && !body.donorName && before.donorName === ANONYMOUS) throw badRequest('Enter the donor\'s name', { donorName: 'required' })
      else if (body.donorName === '') set.donorName = ANONYMOUS
      if (!Object.keys(set).length) throw badRequest('Nothing to change')
      if (set.amount !== undefined && set.amount !== before.amount && before.pledgeId && before.status === 'approved')
        await adjustPledge(communityId, before.pledgeId, (set.amount as number) - before.amount, session)
      const after = await Donation.findOneAndUpdate({ communityId, _id: before._id, status: before.status }, { $set: set }, { new: true, session, runValidators: true })
      if (!after) throw conflict('Someone else changed this gift just now')
      return {
        result: after,
        activity: { communityId, action: 'donation.updated', actor: actorOf(req), entity: { type: 'donation', id: after._id, label: after.donorName }, before: before.toObject(), after: after.toObject(), reason },
      }
    })
    res.json(updated.toJSON())
  })

  // ---------------- Promises (pledges) ----------------

  r.get(`${base}/pledges`, resolveCommunity, auth, visibleTo('contributions'), async (req, res) => {
    const staff = isStaff(req)
    const list = await Pledge.find({ communityId: req.community!._id }).limit(2000).lean<PledgeDoc[]>()
    const order: Record<string, number> = { pending: 0, partial: 1, paid: 2, cancelled: 3 }
    list.sort((a, b) => order[a.status]! - order[b.status]! || b.createdAt.localeCompare(a.createdAt))
    res.json(list.map((p) => (staff ? toClient(p as never) : publicGift(p as never))))
  })

  const pledgeBody = z.object({
    donorName: text(100).optional(),
    memberId: optionalId,
    phone,
    amount,
    campaignId: optionalId,
    fund: text(40).default('general'),
    dueDate: z.union([day, z.literal('')]).optional().transform((v) => v || undefined),
    note: text(500).optional(),
  })

  // Anyone can promise. Nothing counts as income until money arrives.
  r.post(`${base}/pledges`, resolveCommunity, auth, publicFormLimit(10), async (req, res) => {
    const body = pledgeBody.parse(req.body)
    const communityId = req.community!._id
    if (!allowed(req, 'payments.record') && body.memberId && body.memberId !== ownMemberId(req)) body.memberId = undefined
    const campaign = await openCampaign(communityId, body.campaignId)
    const fund = campaign?.fund ?? body.fund
    await checkFund(communityId, fund)
    const pledge = await withActivity(req, async (session) => {
      const member = body.memberId ? await Member.findOne({ communityId, _id: oid(body.memberId) }).session(session ?? null).lean<MemberDoc>() : null
      const donorName = member?.name ?? body.donorName
      if (!donorName) throw badRequest('Name is required', { donorName: 'required' })
      const [created] = await Pledge.create(
        [{ communityId, donorName, memberId: member?._id, phone: body.phone, amount: body.amount, paid: 0, campaignId: campaign?._id, fund, dueDate: body.dueDate, createdAt: todayBD(), status: 'pending', note: body.note }],
        { session },
      )
      return {
        result: created!,
        activity: { communityId, action: 'pledge.created', actor: actorOf(req), entity: { type: 'pledge', id: created!._id, label: donorName }, after: created!.toObject() },
      }
    })
    res.status(201).json(pledge.toJSON())
  })

  const payPledgeBody = z.object({ amount: amount.optional(), method: method.default('cash'), txnRef: text(60).optional(), date: day.optional() })

  /** Money received against a promise, in full or in part. Recorded as a confirmed gift. */
  r.post(`${base}/pledges/:id/pay`, resolveCommunity, auth, permit('payments.record'), async (req, res) => {
    const pledgeId = id.parse(req.params.id)
    const body = payPledgeBody.parse(req.body ?? {})
    const communityId = req.community!._id
    const updated = await withActivity(req, async (session) => {
      const before = await Pledge.findOne({ communityId, _id: oid(pledgeId) }).session(session ?? null)
      if (!before) throw notFound('Promise not found')
      if (before.status === 'paid' || before.status === 'cancelled') throw badRequest('This promise is already closed')
      const remaining = before.amount - before.paid
      const pay = body.amount ?? remaining
      if (pay > remaining) throw badRequest('More than the amount still due', { amount: 'too_much' })
      const paid = before.paid + pay
      const after = await Pledge.findOneAndUpdate(
        { communityId, _id: before._id, paid: before.paid },
        { $set: { paid, status: paid >= before.amount ? 'paid' : 'partial' } },
        { new: true, session },
      )
      if (!after) throw conflict('This promise changed just now. Please try again.')
      await Donation.create(
        [
          {
            communityId,
            donorName: before.donorName,
            memberId: before.memberId,
            amount: pay,
            campaignId: before.campaignId,
            fund: before.fund,
            method: body.method,
            txnRef: body.txnRef,
            date: body.date ?? todayBD(),
            anonymous: false,
            pledgeId: before._id,
            status: 'approved',
            recordedBy: actorName(req),
          },
        ],
        { session },
      )
      return {
        result: after,
        activity: { communityId, action: 'pledge.paid', actor: actorOf(req), entity: { type: 'pledge', id: after._id, label: after.donorName }, before: before.toObject(), after: after.toObject(), meta: { amount: pay } },
      }
    })
    res.json(updated.toJSON())
  })

  r.post(`${base}/pledges/:id/cancel`, resolveCommunity, auth, permit('payments.record'), async (req, res) => {
    const pledgeId = id.parse(req.params.id)
    const reason = text(300).optional().parse(req.body?.reason)
    const communityId = req.community!._id
    const updated = await withActivity(req, async (session) => {
      const before = await Pledge.findOne({ communityId, _id: oid(pledgeId) }).session(session ?? null)
      if (!before) throw notFound('Promise not found')
      if (before.status === 'paid') throw badRequest('A paid promise cannot be cancelled')
      if (before.status === 'cancelled') throw badRequest('This promise is already cancelled')
      const after = await Pledge.findOneAndUpdate({ communityId, _id: before._id }, { $set: { status: 'cancelled' } }, { new: true, session })
      return {
        result: after!,
        activity: { communityId, action: 'pledge.cancelled', actor: actorOf(req), entity: { type: 'pledge', id: before._id, label: before.donorName }, before: before.toObject(), after: after!.toObject(), reason },
      }
    })
    res.json(updated.toJSON())
  })

  // ---------------- Expenses ----------------

  r.get(`${base}/expenses`, resolveCommunity, auth, visibleTo('finances'), async (req, res) => {
    const list = await Expense.find({ communityId: req.community!._id }).sort({ date: -1, _id: -1 }).limit(2000).lean()
    res.json(list.map((e) => toClient(e as never)))
  })

  const expenseBody = z.object({
    title: text(150).min(1, 'Title is required'),
    date: day,
    description: text(2000).default(''),
    amount,
    category: text(60).default('Other'),
    fund: text(40).default('general'),
    receiptName: text(200).optional(),
  })

  r.post(`${base}/expenses`, resolveCommunity, auth, permit('expenses.create'), async (req, res) => {
    const body = expenseBody.parse(req.body)
    const communityId = req.community!._id
    await checkFund(communityId, body.fund)
    const expense = await withActivity(req, async (session) => {
      const [created] = await Expense.create([{ communityId, ...body, createdBy: actorName(req) }], { session })
      return {
        result: created!,
        activity: { communityId, action: 'expense.created', actor: actorOf(req), entity: { type: 'expense', id: created!._id, label: created!.title }, after: created!.toObject() },
      }
    })
    res.status(201).json(expense.toJSON())
  })

  // Correct an expense (title, date, amount, category, fund, description). Before/after go into the activity log.
  r.patch(`${base}/expenses/:id`, resolveCommunity, auth, permit('expenses.create'), async (req, res) => {
    const expenseId = id.parse(req.params.id)
    const body = expenseBody.omit({ receiptName: true }).partial().strict().parse(req.body)
    const communityId = req.community!._id
    if (body.fund) await checkFund(communityId, body.fund)
    const updated = await withActivity(req, async (session) => {
      const before = await Expense.findOne({ communityId, _id: oid(expenseId) }).session(session ?? null).lean<ExpenseDoc>()
      if (!before) throw notFound('Expense not found')
      const after = await Expense.findOneAndUpdate({ communityId, _id: before._id }, { $set: body }, { new: true, session, runValidators: true })
      const fields = Object.keys(body) as (keyof typeof body)[]
      return {
        result: after!,
        activity: {
          communityId,
          action: 'expense.updated',
          actor: actorOf(req),
          entity: { type: 'expense', id: before._id, label: after!.title },
          before: Object.fromEntries(fields.map((f) => [f, (before as Record<string, unknown>)[f]])),
          after: Object.fromEntries(fields.map((f) => [f, (after!.toObject() as Record<string, unknown>)[f]])),
        },
      }
    })
    res.json(updated.toJSON())
  })

  // ---------------- Receipts ----------------

  /** Recognise the file by its first bytes, not by what the browser claims. */
  const kindOf = (b: Buffer) =>
    b.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf'
      : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg'
        : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'image/png'
          : undefined

  // Upload (or replace) an expense's receipt: the raw file as the request body, ?name=file.pdf
  r.put(
    `${base}/expenses/:id/receipt`,
    resolveCommunity,
    auth,
    permit('expenses.create'),
    express.raw({ type: () => true, limit: '4mb' }),
    async (req, res) => {
      const expenseId = id.parse(req.params.id)
      const name = text(200).min(1).catch('receipt').parse(req.query.name).replace(/[\\/\r\n"]/g, '_')
      const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
      const contentType = kindOf(data)
      if (!contentType) throw badRequest('Upload a PDF, JPG or PNG file', { file: 'type' })
      const communityId = req.community!._id
      const sha256 = createHash('sha256').update(data).digest('hex')
      // With external storage, the file goes there first (its key includes the fingerprint, so a retry is harmless).
      const files = fileStore()
      const storageKey = files ? `${String(communityId)}/receipts/${expenseId}/${sha256}` : undefined
      if (files && !(await Expense.exists({ communityId, _id: oid(expenseId) }))) throw notFound('Expense not found')
      if (files) await files.put(storageKey!, data, contentType)
      await withActivity(req, async (session) => {
        const expense = await Expense.findOne({ communityId, _id: oid(expenseId) }).session(session ?? null)
        if (!expense) throw notFound('Expense not found')
        const before = await Receipt.findOne({ communityId, expenseId: expense._id }).session(session ?? null).lean<ReceiptDoc>()
        await Receipt.findOneAndUpdate(
          { communityId, expenseId: expense._id },
          storageKey
            ? { $set: { name, contentType, size: data.length, sha256, storageKey }, $unset: { data: 1 } }
            : { $set: { name, contentType, size: data.length, sha256, data }, $unset: { storageKey: 1 } },
          { upsert: true, session },
        )
        await Expense.updateOne({ communityId, _id: expense._id }, { $set: { hasReceipt: true, receiptName: name } }, { session })
        return {
          result: null,
          activity: {
            communityId,
            action: before ? 'expense.receipt_replaced' : 'expense.receipt_attached',
            actor: actorOf(req),
            entity: { type: 'expense', id: expense._id, label: expense.title },
            before: before ? { name: before.name, size: before.size, sha256: before.sha256 } : undefined,
            after: { name, size: data.length, sha256 },
          },
        }
      })
      res.json({ ok: true, name, size: data.length })
    },
  )

  // Open a receipt. Same visibility as the finances page.
  r.get(`${base}/expenses/:id/receipt`, resolveCommunity, auth, visibleTo('finances'), async (req, res) => {
    const expenseId = id.parse(req.params.id)
    const receipt = await Receipt.findOne({ communityId: req.community!._id, expenseId: oid(expenseId) }).select('+data').lean<ReceiptDoc & { data?: Buffer }>()
    if (!receipt) throw notFound('No receipt for this expense')
    let bytes: Buffer | null
    if (receipt.storageKey) {
      const files = fileStore()
      if (!files) throw new AppError(503, 'not_configured', 'Receipt storage is not set up')
      bytes = await files.get(receipt.storageKey)
    } else {
      // .lean() gives MongoDB's Binary wrapper; its .buffer holds the bytes.
      const raw = receipt.data as unknown
      bytes = raw ? (Buffer.isBuffer(raw) ? raw : Buffer.from((raw as { buffer: Uint8Array }).buffer)) : null
    }
    if (!bytes) throw notFound('The receipt file is missing')
    res.set({
      'Content-Type': receipt.contentType,
      'Content-Length': String(bytes.length),
      'Content-Disposition': `inline; filename="${encodeURIComponent(receipt.name)}"`,
      'Cache-Control': 'private, max-age=3600',
      // A receipt is shown as a document, never run as a page.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; object-src 'self'",
    })
    res.end(bytes)
  })

  return r
}

