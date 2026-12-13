import { todayBD } from '../../lib/dates.js'
import type { ClientSession, Types } from 'mongoose'
import { Fund, Payment, Donation, Expense, Pledge, type PaymentDoc, type DonationDoc, type ExpenseDoc, type PledgeDoc } from '../../models/Money.js'
import { Member, Due, type MemberDoc, type DueDoc } from '../../models/Member.js'
import type { CommunityDoc } from '../../models/Community.js'
import { thisMonthBD } from '../../lib/dates.js'
import { badRequest } from '../../lib/errors.js'

export const GENERAL_FUND = { key: 'general', name: 'সাধারণ তহবিল' }

/** Every community has a general fund; it is created the first time anyone needs it. */
export async function ensureGeneralFund(communityId: Types.ObjectId) {
  await Fund.updateOne({ communityId, key: GENERAL_FUND.key }, { $setOnInsert: { name: GENERAL_FUND.name } }, { upsert: true })
}

/** Refuses money records that point to a fund this community doesn't have. */
export async function checkFund(communityId: Types.ObjectId, key: string, session?: ClientSession) {
  if (key === GENERAL_FUND.key) return ensureGeneralFund(communityId)
  if (!(await Fund.exists({ communityId, key }).session(session ?? null))) throw badRequest('Choose a fund from the list', { fund: 'invalid' })
}

type Summable = { aggregate: typeof Payment.aggregate }
const sumBy = async (model: Summable, match: Record<string, unknown>, by: string) => {
  const rows = await (model as typeof Payment).aggregate<{ _id: unknown; total: number }>([
    { $match: match },
    { $group: { _id: '$' + by, total: { $sum: '$amount' } } },
  ])
  return new Map(rows.map((r) => [String(r._id), r.total]))
}

/** Each fund's balance: confirmed dues and gifts in, expenses out. */
export async function fundBalances(communityId: Types.ObjectId) {
  await ensureGeneralFund(communityId)
  const [funds, paid, given, spent] = await Promise.all([
    Fund.find({ communityId }).sort({ createdAt: 1 }).lean(),
    sumBy(Payment, { communityId, status: 'approved' }, 'fund'),
    sumBy(Donation, { communityId, status: 'approved' }, 'fund'),
    sumBy(Expense, { communityId }, 'fund'),
  ])
  return funds.map((f) => ({ id: f.key, name: f.name, balance: (paid.get(f.key) ?? 0) + (given.get(f.key) ?? 0) - (spent.get(f.key) ?? 0) }))
}

/** Money raised for each appeal, from confirmed gifts only. */
export const campaignTotals = (communityId: Types.ObjectId) =>
  sumBy(Donation, { communityId, status: 'approved', campaignId: { $exists: true, $ne: null } }, 'campaignId')

const generated = new Map<string, string>()

/**
 * Makes sure every active permanent member has a due for every month from the community's
 * "dues start" month (Settings; not set = this month) up to this month. Before that month: none. Cheap to call often:
 * it runs at most once per community per month per server, and is safe to repeat.
 */
export async function ensureCurrentDues(community: CommunityDoc, force = false) {
  const { year, month } = thisMonthBD()
  const tag = `${year}-${month}`
  const id = String(community._id)
  if (!force && generated.get(id) === tag) return
  const monthlyDue = community.monthlyDue ?? 0
  const modules = community.modules as Record<string, boolean> | undefined
  if (monthlyDue > 0 && modules?.dues !== false) {
    const now = `${year}-${String(month).padStart(2, '0')}`
    const start = /^\d{4}-\d{2}$/.test(community.duesFrom ?? '') ? community.duesFrom! : now
    const months: { y: number; m: number; end: string }[] = []
    for (let [y, m] = start.split('-').map(Number) as [number, number]; `${y}-${String(m).padStart(2, '0')}` <= now && months.length < 120; m === 12 ? ((y += 1), (m = 1)) : (m += 1))
      months.push({ y, m, end: `${y}-${String(m).padStart(2, '0')}-31` })
    if (months.length) {
      const members = await Member.find({ communityId: community._id, status: 'active', type: 'permanent', joinedAt: { $lte: `${now}-31` } }).select('_id joinedAt duesSince').lean<{ _id: Types.ObjectId; joinedAt?: string; duesSince?: string }[]>()
      const ops = members.flatMap((mem) =>
        months
          // A month counts from the later of joining and the member's own dues start.
          .filter((x) => (!mem.joinedAt || mem.joinedAt.slice(0, 7) <= x.end.slice(0, 7)) && (!mem.duesSince || mem.duesSince.slice(0, 7) <= x.end.slice(0, 7)))
          .map((x) => ({
            updateOne: {
              filter: { communityId: community._id, memberId: mem._id, year: x.y, month: x.m },
              update: { $setOnInsert: { amount: monthlyDue, status: 'due' } },
              upsert: true,
            },
          })),
      )
      if (ops.length) await Due.bulkWrite(ops, { ordered: false })
    }
  }
  generated.set(id, tag)
}

/**
 * Removes months that were added but should not be owed (the dues start moved later), unless
 * something already points at them: paid or waived months, advance months, and months in a
 * payment still waiting for approval all stay.
 */
export async function pruneUnpaidDues(communityId: Types.ObjectId, opts: { before: string; memberId?: Types.ObjectId }) {
  const [y, m] = opts.before.split('-').map(Number) as [number, number]
  const waiting = await Payment.find({ communityId, status: 'submitted' }).select('dueIds').lean<{ dueIds: Types.ObjectId[] }[]>()
  const held = waiting.flatMap((p) => p.dueIds)
  const filter: Record<string, unknown> = {
    communityId,
    status: 'due',
    advance: { $ne: true },
    _id: { $nin: held },
    $or: [{ year: { $lt: y } }, { year: y, month: { $lt: m } }],
  }
  if (opts.memberId) filter.memberId = opts.memberId
  const res = await Due.deleteMany(filter)
  return res.deletedCount
}

/** The year's numbers for the dashboard and the public finances page. */
export async function yearSummary(communityId: Types.ObjectId, year: number) {
  const y = String(year)
  const inYear = { $gte: `${y}-01-01`, $lte: `${y}-12-31` }
  const all = async (model: Summable, match: Record<string, unknown>) => (await sumBy(model, { communityId, ...match }, 'communityId')).get(String(communityId)) ?? 0
  const [allCollected, allDonations, allSpent, allOwed, firstPay, firstGift, firstSpend] = await Promise.all([
    all(Payment, { status: 'approved' }),
    all(Donation, { status: 'approved' }),
    all(Expense, {}),
    all(Due as unknown as Summable, { status: 'due' }),
    Payment.findOne({ communityId }).sort({ paidAt: 1 }).select('paidAt').lean<{ paidAt?: string }>(),
    Donation.findOne({ communityId }).sort({ date: 1 }).select('date').lean<{ date?: string }>(),
    Expense.findOne({ communityId }).sort({ date: 1 }).select('date').lean<{ date?: string }>(),
  ])
  const thisYear = Number(todayBD().slice(0, 4))
  const firstYear = Math.min(thisYear, ...[firstPay?.paidAt, firstGift?.date, firstSpend?.date].filter(Boolean).map((d) => Number(d!.slice(0, 4))))
  const [approved, gifts, expenses, dues, members, pledges] = await Promise.all([
    Payment.find({ communityId, status: 'approved', paidAt: inYear }).select('memberId amount paidAt').lean<PaymentDoc[]>(),
    Donation.find({ communityId, status: 'approved', date: inYear }).select('memberId donorName amount date').lean<DonationDoc[]>(),
    Expense.find({ communityId, date: inYear }).select('amount date').lean<ExpenseDoc[]>(),
    Due.find({ communityId, year }).select('memberId amount status').lean<DueDoc[]>(),
    Member.find({ communityId, status: 'active' }).select('name type').lean<MemberDoc[]>(),
    Pledge.find({ communityId, status: { $in: ['pending', 'partial'] } }).select('amount paid').lean<PledgeDoc[]>(),
  ])
  const total = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0)
  const collected = total(approved)
  const donations = total(gifts)
  const spent = total(expenses)
  const open = dues.filter((d) => d.status === 'due')
  const names = new Map(members.map((m) => [String(m._id), m.name]))
  const byMember = (list: { memberId: unknown; amount: number }[]) => {
    const map = new Map<string, number>()
    list.forEach((x) => map.set(String(x.memberId), (map.get(String(x.memberId)) ?? 0) + x.amount))
    return [...map.entries()]
      .map(([memberId, t]) => ({ memberId, name: names.get(memberId) ?? '—', total: t }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
  }
  const permanent = members.filter((m) => m.type === 'permanent')
  const owing = new Set(open.map((d) => String(d.memberId)))
  return {
    year,
    /** Years that have money records, newest first (for year pickers). */
    years: Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i),
    collected,
    donations,
    spent,
    /** This year's income minus this year's spending. */
    yearNet: collected + donations - spent,
    /** Money in hand: everything ever received minus everything ever spent. */
    balance: allCollected + allDonations - allSpent,
    /** Since the community started using CommunityHub (including imported records). */
    allTime: { collected: allCollected, donations: allDonations, spent: allSpent, balance: allCollected + allDonations - allSpent, outstanding: allOwed },
    outstanding: total(open),
    members: members.length,
    permanentMembers: permanent.length,
    supporters: members.length - permanent.length,
    membersPaid: permanent.filter((m) => !owing.has(String(m._id))).length,
    contributors: new Set(gifts.map((d) => (d.memberId ? String(d.memberId) : d.donorName))).size,
    pledgedOutstanding: pledges.reduce((s, p) => s + p.amount - p.paid, 0),
    monthly: Array.from({ length: 12 }, (_, i) => {
      const mm = `${y}-${String(i + 1).padStart(2, '0')}`
      return {
        month: i + 1,
        collected: total(approved.filter((p) => p.paidAt.startsWith(mm))) + total(gifts.filter((d) => d.date.startsWith(mm))),
        spent: total(expenses.filter((e) => e.date.startsWith(mm))),
      }
    }),
    topContributors: byMember(approved),
    topOutstanding: byMember(open),
  }
}
