import { Router } from 'express'
import { z } from 'zod'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, permit, requireAuth } from '../../middleware/auth.js'
import { forbidden } from '../../lib/errors.js'
import { Member, type MemberDoc } from '../../models/Member.js'
import { Donation, Expense } from '../../models/Money.js'
import { withActivity } from '../activity/record.js'
import { ensureGeneralFund } from './ledger.js'

/**
 * One-time move of a community's records from its old PHP/MySQL site. Owner only.
 * Run first without ?apply=1 to see what would happen. Safe to repeat: every imported record keeps
 * its old ID (legacyId) and is skipped the second time. Old passwords are never accepted.
 */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const taka = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const n = Math.round(Number(v) * 100)
  if (!Number.isFinite(n) || n <= 0) ctx.addIssue({ code: 'custom', message: 'Amount must be above 0' })
  return n
})
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const body = z.object({
  source: z.string().min(3).max(60),
  members: z.array(z.object({ id: z.number().int(), name: z.string().trim().min(1).max(100) })).max(5000),
  payments: z
    .array(
      z.object({
        id: z.number().int(),
        memberId: z.number().int(),
        month: z.enum(MONTHS),
        year: z.number().int().min(2000).max(2100),
        amount: taka,
        status: z.enum(['paid', 'pending']),
        date: day.nullable(),
        addedBy: z.string().max(60).nullable(),
      }),
    )
    .max(20000),
  expenses: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(150),
        date: day,
        amount: taka,
        description: z.string().max(2000).default(''),
        receipt: z.string().max(200).nullable().optional(),
        addedBy: z.string().max(60).nullable().optional(),
        createdAt: z.string().max(30),
      }),
    )
    .max(5000),
  /** Old "member" rows that were really "name withheld" gifts, not people. */
  anonymousMemberIds: z.array(z.number().int()).default([]),
  /** Old duplicate rows: payments of `from` go to `to`, and `from` is not imported. */
  merge: z.array(z.object({ from: z.number().int(), to: z.number().int() })).default([]),
  /** permanent = owes the monthly amount; supporter = gives when they can. */
  memberType: z.enum(['permanent', 'supporter']).default('supporter'),
})

const ANONYMOUS = 'নাম প্রকাশে অনিচ্ছুক'

export function importRouter(jwtSecret: string) {
  const r = Router()

  r.post('/communities/:slug/import/legacy', resolveCommunity, requireAuth(jwtSecret), permit('settings.manage'), async (req, res) => {
    if (req.auth!.role !== 'owner') throw forbidden('Only the owner can import old data')
    const data = body.parse(req.body)
    const apply = req.query.apply === '1'
    const community = req.community!
    const communityId = community._id
    const tag = (kind: string, id: string | number) => `${data.source}:${kind}:${id}`

    const anonymous = new Set(data.anonymousMemberIds)
    const mergedInto = new Map(data.merge.map((m) => [m.from, m.to]))
    const known = new Set(data.members.map((m) => m.id))
    const problems: string[] = []
    for (const p of data.payments) if (!known.has(p.memberId)) problems.push(`Payment ${p.id} points to unknown member ${p.memberId}`)
    for (const m of data.merge) if (!known.has(m.from) || !known.has(m.to)) problems.push(`Merge ${m.from}→${m.to}: unknown member`)

    // Members to create (in old-ID order, so numbers follow the old list).
    const people = data.members.filter((m) => !anonymous.has(m.id) && !mergedInto.has(m.id)).sort((a, b) => a.id - b.id)
    const firstDate = new Map<number, string>()
    const dateOf = (p: (typeof data.payments)[number]) => p.date ?? `${p.year}-${String(MONTHS.indexOf(p.month) + 1).padStart(2, '0')}-01`
    for (const p of data.payments) {
      const who = mergedInto.get(p.memberId) ?? p.memberId
      const d = dateOf(p)
      if (!firstDate.has(who) || d < firstDate.get(who)!) firstDate.set(who, d)
    }

    const [existingMembers, existingGifts, existingExpenses] = await Promise.all([
      Member.find({ communityId, legacyId: { $in: people.map((m) => tag('member', m.id)) } }).lean<MemberDoc[]>(),
      Donation.find({ communityId, legacyId: { $in: data.payments.map((p) => tag('payment', p.id)) } }).select('legacyId').lean<{ legacyId: string }[]>(),
      Expense.find({ communityId, legacyId: { $in: data.expenses.map((e) => tag('expense', e.createdAt)) } }).select('legacyId').lean<{ legacyId: string }[]>(),
    ])
    const haveMember = new Map(existingMembers.map((m) => [m.legacyId!, m]))
    const haveGift = new Set(existingGifts.map((g) => g.legacyId))
    const haveExpense = new Set(existingExpenses.map((e) => e.legacyId))

    const newPeople = people.filter((m) => !haveMember.has(tag('member', m.id)))
    const newPayments = data.payments.filter((p) => !haveGift.has(tag('payment', p.id)))
    const newExpenses = data.expenses.filter((e) => !haveExpense.has(tag('expense', e.createdAt)))

    const byYear: Record<string, { gifts: number; amount: number; waiting: number; expenses: number }> = {}
    const year = (d: string) => (byYear[d.slice(0, 4)] ??= { gifts: 0, amount: 0, waiting: 0, expenses: 0 })
    for (const p of data.payments) {
      const y = year(dateOf(p))
      if (p.status === 'paid') {
        y.gifts++
        y.amount += p.amount
      } else y.waiting += p.amount
    }
    for (const e of data.expenses) year(e.date).expenses += e.amount

    const report = {
      apply,
      problems,
      members: { inFile: data.members.length, toCreate: newPeople.length, alreadyImported: people.length - newPeople.length, anonymousRows: anonymous.size, merged: mergedInto.size, type: data.memberType },
      gifts: { inFile: data.payments.length, toCreate: newPayments.length, alreadyImported: data.payments.length - newPayments.length, waitingForCheck: newPayments.filter((p) => p.status === 'pending').length },
      expenses: { inFile: data.expenses.length, toCreate: newExpenses.length, alreadyImported: data.expenses.length - newExpenses.length },
      byYear,
    }
    if (!apply || problems.length) return res.json(report)

    await ensureGeneralFund(communityId)
    const prefix = (community.logoText || community.slug.slice(0, 3)).toUpperCase()

    await withActivity(req, async (session) => {
      // Continue numbering after any members that already exist.
      const numbered = await Member.find({ communityId, memberNo: { $gt: '' } }).select('memberNo').session(session ?? null).lean<MemberDoc[]>()
      let n = numbered.reduce((max, m) => Math.max(max, Number(m.memberNo.split('-').pop()) || 0), 0)
      const created = await Member.create(
        newPeople.map((m) => ({
          communityId,
          name: m.name,
          memberNo: `${prefix}-${String(++n).padStart(3, '0')}`,
          type: data.memberType,
          joinedAt: firstDate.get(m.id) ?? '2025-05-17',
          status: 'active',
          legacyId: tag('member', m.id),
        })),
        { session, ordered: true },
      )
      const idOf = new Map<number, MemberDoc>()
      for (const m of [...existingMembers, ...created.map((c) => c.toObject() as MemberDoc)]) idOf.set(Number(m.legacyId!.split(':').pop()), m)

      await Donation.create(
        newPayments.map((p) => {
          const anon = anonymous.has(p.memberId)
          const member = anon ? undefined : idOf.get(mergedInto.get(p.memberId) ?? p.memberId)
          return {
            communityId,
            donorName: anon ? ANONYMOUS : member!.name,
            memberId: member?._id,
            amount: p.amount,
            fund: 'general',
            method: 'cash',
            date: dateOf(p),
            anonymous: anon,
            note: `পুরনো সাইট: ${p.month} ${p.year}`,
            status: p.status === 'paid' ? 'approved' : 'submitted',
            recordedBy: `${p.addedBy ?? 'unknown'} (old site)`,
            legacyId: tag('payment', p.id),
          }
        }),
        { session, ordered: true },
      )
      await Expense.create(
        newExpenses.map((e) => ({
          communityId,
          title: e.title,
          date: e.date,
          description: e.description.replace(/\r\n/g, '\n').trim(),
          amount: e.amount,
          category: 'Other',
          fund: 'general',
          receiptName: e.receipt ?? undefined,
          createdBy: `${e.addedBy ?? 'unknown'} (old site)`,
          legacyId: tag('expense', e.createdAt),
        })),
        { session, ordered: true },
      )
      return {
        result: null,
        activity: {
          communityId,
          action: 'data.imported',
          actor: actorOf(req),
          entity: { type: 'community', id: communityId, label: data.source },
          meta: { source: data.source, members: newPeople.length, gifts: newPayments.length, expenses: newExpenses.length, merged: data.merge, anonymousMemberIds: data.anonymousMemberIds, byYear },
        },
      }
    })
    res.json(report)
  })

  return r
}
