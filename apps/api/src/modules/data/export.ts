import { Router } from 'express'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, requireAuth } from '../../middleware/auth.js'
import { forbidden } from '../../lib/errors.js'
import { xlsxWorkbook, type Sheet } from '../../lib/xlsx.js'
import { Member, Due, type MemberDoc } from '../../models/Member.js'
import { Payment, Donation, Pledge, Expense, Campaign, Notice, type PaymentDoc, type DonationDoc, type PledgeDoc, type ExpenseDoc } from '../../models/Money.js'
import { Activity, type ActivityDoc } from '../../models/Activity.js'
import { BloodDonor, type DonorDoc } from '../../models/Blood.js'
import { recordActivity } from '../activity/record.js'
import { fundBalances } from './ledger.js'

const taka = (poisha: number | undefined) => (poisha ? poisha / 100 : 0)
const METHOD: Record<string, string> = { cash: 'Cash', mobile: 'Mobile banking', bkash: 'Mobile banking', nagad: 'Mobile banking', bank: 'Bank' }

/**
 * Everything the community has, as one Excel workbook with a sheet each: members, monthly dues, dues
 * payments, gifts, promises, expenses, funds, appeals, notices and the change history.
 * Owner only, and the download itself is recorded.
 */
export function exportRouter(jwtSecret: string) {
  const r = Router()
  r.get('/communities/:slug/export.xlsx', resolveCommunity, requireAuth(jwtSecret), async (req, res) => {
    if (req.auth!.role !== 'owner') throw forbidden('Only the owner can download all data')
    const community = req.community!
    const communityId = community._id
    const [members, dues, payments, gifts, pledges, expenses, funds, campaigns, notices, history, donors] = await Promise.all([
      Member.find({ communityId }).sort({ memberNo: 1, name: 1 }).lean<MemberDoc[]>(),
      Due.find({ communityId }).sort({ year: 1, month: 1 }).lean(),
      Payment.find({ communityId }).sort({ paidAt: 1, _id: 1 }).lean<PaymentDoc[]>(),
      Donation.find({ communityId }).sort({ date: 1, _id: 1 }).lean<DonationDoc[]>(),
      Pledge.find({ communityId }).lean<PledgeDoc[]>(),
      Expense.find({ communityId }).sort({ date: 1, _id: 1 }).lean<ExpenseDoc[]>(),
      fundBalances(communityId),
      Campaign.find({ communityId }).lean(),
      Notice.find({ communityId }).sort({ date: -1 }).lean(),
      Activity.find({ communityId }).sort({ at: -1 }).limit(50_000).lean<ActivityDoc[]>(),
      BloodDonor.find({ communityId }).sort({ bloodGroup: 1, name: 1 }).lean<DonorDoc[]>(),
    ])
    const memberById = new Map(members.map((m) => [String(m._id), m]))
    const who = (id: unknown) => memberById.get(String(id))
    const fundName = (key: unknown) => funds.find((f) => f.id === key)?.name ?? String(key ?? '')
    const appeal = (id: unknown) => campaigns.find((c) => String(c._id) === String(id))?.title ?? ''
    const dueById = new Map(dues.map((d) => [String(d._id), d]))
    const ym = (d: { year: number; month: number }) => `${d.year}-${String(d.month).padStart(2, '0')}`
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'medium' })

    const sheets: Sheet[] = [
      { name: 'Members', header: ['Member no', 'Name', 'Phone', 'Village', 'Blood group', 'Type', 'Status', 'Joined', 'Pays dues since'],
          rows: members.map((m) => [m.memberNo, m.name, m.phone, m.village, m.bloodGroup, m.type, m.status, m.joinedAt, m.duesSince ?? '']),
      },
      { name: 'Monthly dues', header: ['Member no', 'Name', 'Month', 'Amount (taka)', 'Status', 'Note'],
          rows: dues.map((d) => [who(d.memberId)?.memberNo ?? '', who(d.memberId)?.name ?? '', ym(d), taka(d.amount), d.status, d.note ?? '']),
      },
      { name: 'Dues payments', header: ['Date paid', 'Member no', 'Name', 'Months', 'Amount (taka)', 'Paid by', 'Transaction ID', 'Fund', 'Status', 'Recorded by', 'Verified by', 'Reversed because'],
          rows: payments.map((p) => [
            p.paidAt, who(p.memberId)?.memberNo ?? '', who(p.memberId)?.name ?? '',
            p.dueIds.map((id) => dueById.get(String(id))).filter(Boolean).map((d) => ym(d!)).join(' '),
            taka(p.amount), METHOD[p.method] ?? p.method, p.txnRef, fundName(p.fund), p.status, p.recordedBy, p.decidedBy ?? '', p.reverseReason ?? '',
          ]),
      },
      { name: 'Gifts', header: ['Date', 'Donor', 'Member no', 'Phone', 'Amount (taka)', 'Paid by', 'Transaction ID', 'Fund', 'Appeal', 'Status', 'Note', 'Recorded by', 'Reversed because'],
          rows: gifts.map((g) => [
            g.date, g.donorName, g.memberId ? (who(g.memberId)?.memberNo ?? '') : '', g.phone ?? '', taka(g.amount), METHOD[g.method] ?? g.method, g.txnRef ?? '',
            fundName(g.fund), g.campaignId ? appeal(g.campaignId) : '', g.status, g.note ?? '', g.recordedBy ?? '', g.reverseReason ?? '',
          ]),
      },
      { name: 'Promises', header: ['Made on', 'Donor', 'Phone', 'Promised (taka)', 'Paid so far (taka)', 'Will pay by', 'Fund', 'Appeal', 'Status', 'Note'],
          rows: pledges.map((p) => [p.createdAt, p.donorName, p.phone ?? '', taka(p.amount), taka(p.paid), p.dueDate ?? '', fundName(p.fund), p.campaignId ? appeal(p.campaignId) : '', p.status, p.note ?? '']),
      },
      { name: 'Expenses', header: ['Date', 'Title', 'Category', 'Details', 'Amount (taka)', 'Fund', 'Receipt file', 'Added by'],
          rows: expenses.map((e) => [e.date, e.title, e.category, e.description, taka(e.amount), fundName(e.fund), e.receiptName ?? '', e.createdBy]),
      },
      { name: 'Funds', header: ['Fund', 'Money in hand (taka)'], rows: funds.map((f) => [f.name, taka(f.balance)]) },
      { name: 'Appeals', header: ['Title', 'Details', 'Ends', 'Closed', 'Fund'], rows: campaigns.map((c) => [c.title, c.description, c.endsAt, c.closed ? 'yes' : 'no', fundName(c.fund)]) },
      { name: 'Notices', header: ['Date', 'Title', 'Message', 'Pinned'], rows: notices.map((n) => [n.date, n.title, n.body, n.pinned ? 'yes' : 'no']) },
      { name: 'Blood donors', header: ['Name', 'Phone', 'Village', 'Blood group', 'Last gave blood', 'Available', 'Status', 'Note'],
          rows: donors.map((d) => [d.name, d.phone, d.village, d.bloodGroup, d.lastDonated, d.available ? 'yes' : 'no', d.status, d.note]) },
      { name: 'Change history', header: ['Time (Asia/Dhaka)', 'Who', 'Role', 'Action', 'Item', 'Changes', 'Reason'],
          rows: history.map((a) => [
            time.format(a.at), a.actor?.name ?? '', a.actor?.role ?? '', a.action, [a.entity?.type, a.entity?.label].filter(Boolean).join(': '),
            (a.changes ?? []).map((c) => `${c.field}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`).join('; '), a.reason ?? '',
          ]),
      },
    ]
    await recordActivity(req, { communityId, action: 'data.exported', actor: actorOf(req), meta: { sheets: sheets.length, members: members.length, payments: payments.length, gifts: gifts.length, expenses: expenses.length } })
    const day = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="${community.slug}-data-${day}.xlsx"`)
    res.setHeader('Cache-Control', 'no-store')
    res.send(xlsxWorkbook(sheets))
  })
  return r
}
