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
 * Makes sure every active permanent member has a due for the current month. Cheap to call often:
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
    const monthEnd = `${year}-${String(month).padStart(2, '0')}-31`
    const members = await Member.find({ communityId: community._id, status: 'active', type: 'permanent', joinedAt: { $lte: monthEnd } }).select('_id').lean()
    if (members.length) {
      await Due.bulkWrite(
        members.map((m) => ({
          updateOne: {
            filter: { communityId: community._id, memberId: m._id, year, month },
            update: { $setOnInsert: { amount: monthlyDue, status: 'due' } },
            upsert: true,
          },
        })),
        { ordered: false },
      )
    }
  }
  generated.set(id, tag)
}

/** The year's numbers for the dashboard and the public finances page. */
export async function yearSummary(communityId: Types.ObjectId, year: number) {
  const y = String(year)
  const inYear = { $gte: `${y}-01-01`, $lte: `${y}-12-31` }
  const all = async (model: Summable, match: Record<string, unknown>) => (await sumBy(model, { communityId, ...match }, 'communityId')).get(String(communityId)) ?? 0
  const [allCollected, allDonations, allSpent, firstPay, firstGift, firstSpend] = await Promise.all([
    all(Payment, { status: 'approved' }),
    all(Donation, { status: 'approved' }),
    all(Expense, {}),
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
    allTime: { collected: allCollected, donations: allDonations, spent: allSpent, balance: allCollected + allDonations - allSpent },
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
