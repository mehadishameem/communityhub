import { Router } from 'express'
import { resolveCommunity } from '../../middleware/tenant.js'
import { actorOf, requireAuth } from '../../middleware/auth.js'
import { forbidden } from '../../lib/errors.js'
import { zipFiles } from '../../lib/zip.js'
import { Member, Due, type MemberDoc } from '../../models/Member.js'
import { Payment, Donation, Pledge, Expense, Campaign, Notice, type PaymentDoc, type DonationDoc, type PledgeDoc, type ExpenseDoc } from '../../models/Money.js'
import { Activity, type ActivityDoc } from '../../models/Activity.js'
import { csvCell } from '../activity/format.js'
import { recordActivity } from '../activity/record.js'
import { fundBalances } from './ledger.js'

const taka = (poisha: number | undefined) => (poisha ? poisha / 100 : 0)
const METHOD: Record<string, string> = { cash: 'Cash', mobile: 'Mobile banking', bkash: 'Mobile banking', nagad: 'Mobile banking', bank: 'Bank' }
/** One CSV file. The BOM makes Excel read Bangla correctly; Windows line endings for Excel too. */
const csv = (header: string[], rows: unknown[][]) =>
  Buffer.from('﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n'), 'utf8')

/**
 * Everything the community has, as spreadsheet files in one .zip: members, monthly dues, dues
 * payments, gifts, promises, expenses, funds, appeals, notices and the change history.
 * Owner only, and the download itself is recorded.
 */
export function exportRouter(jwtSecret: string) {
  const r = Router()
  r.get('/communities/:slug/export.zip', resolveCommunity, requireAuth(jwtSecret), async (req, res) => {
    if (req.auth!.role !== 'owner') throw forbidden('Only the owner can download all data')
    const community = req.community!
    const communityId = community._id
    const [members, dues, payments, gifts, pledges, expenses, funds, campaigns, notices, history] = await Promise.all([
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
    ])
    const memberById = new Map(members.map((m) => [String(m._id), m]))
    const who = (id: unknown) => memberById.get(String(id))
    const fundName = (key: unknown) => funds.find((f) => f.id === key)?.name ?? String(key ?? '')
    const appeal = (id: unknown) => campaigns.find((c) => String(c._id) === String(id))?.title ?? ''
    const dueById = new Map(dues.map((d) => [String(d._id), d]))
    const ym = (d: { year: number; month: number }) => `${d.year}-${String(d.month).padStart(2, '0')}`
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'medium' })

    const files = [
      {
        name: '01-members.csv',
        data: csv(
          ['Member no', 'Name', 'Phone', 'Village', 'Blood group', 'Type', 'Status', 'Joined', 'Pays dues since'],
          members.map((m) => [m.memberNo, m.name, m.phone, m.village, m.bloodGroup, m.type, m.status, m.joinedAt, m.duesSince ?? '']),
        ),
      },
      {
        name: '02-monthly-dues.csv',
        data: csv(
          ['Member no', 'Name', 'Month', 'Amount (taka)', 'Status', 'Note'],
          dues.map((d) => [who(d.memberId)?.memberNo ?? '', who(d.memberId)?.name ?? '', ym(d), taka(d.amount), d.status, d.note ?? '']),
        ),
      },
      {
        name: '03-dues-payments.csv',
        data: csv(
          ['Date paid', 'Member no', 'Name', 'Months', 'Amount (taka)', 'Paid by', 'Transaction ID', 'Fund', 'Status', 'Recorded by', 'Verified by', 'Reversed because'],
          payments.map((p) => [
            p.paidAt, who(p.memberId)?.memberNo ?? '', who(p.memberId)?.name ?? '',
            p.dueIds.map((id) => dueById.get(String(id))).filter(Boolean).map((d) => ym(d!)).join(' '),
            taka(p.amount), METHOD[p.method] ?? p.method, p.txnRef, fundName(p.fund), p.status, p.recordedBy, p.decidedBy ?? '', p.reverseReason ?? '',
          ]),
        ),
      },
      {
        name: '04-gifts.csv',
        data: csv(
          ['Date', 'Donor', 'Member no', 'Phone', 'Amount (taka)', 'Paid by', 'Transaction ID', 'Fund', 'Appeal', 'Status', 'Note', 'Recorded by', 'Reversed because'],
          gifts.map((g) => [
            g.date, g.donorName, g.memberId ? (who(g.memberId)?.memberNo ?? '') : '', g.phone ?? '', taka(g.amount), METHOD[g.method] ?? g.method, g.txnRef ?? '',
            fundName(g.fund), g.campaignId ? appeal(g.campaignId) : '', g.status, g.note ?? '', g.recordedBy ?? '', g.reverseReason ?? '',
          ]),
        ),
      },
      {
        name: '05-promises.csv',
        data: csv(
          ['Made on', 'Donor', 'Phone', 'Promised (taka)', 'Paid so far (taka)', 'Will pay by', 'Fund', 'Appeal', 'Status', 'Note'],
          pledges.map((p) => [p.createdAt, p.donorName, p.phone ?? '', taka(p.amount), taka(p.paid), p.dueDate ?? '', fundName(p.fund), p.campaignId ? appeal(p.campaignId) : '', p.status, p.note ?? '']),
        ),
      },
      {
        name: '06-expenses.csv',
        data: csv(
          ['Date', 'Title', 'Category', 'Details', 'Amount (taka)', 'Fund', 'Receipt file', 'Added by'],
          expenses.map((e) => [e.date, e.title, e.category, e.description, taka(e.amount), fundName(e.fund), e.receiptName ?? '', e.createdBy]),
        ),
      },
      { name: '07-funds.csv', data: csv(['Fund', 'Money in hand (taka)'], funds.map((f) => [f.name, taka(f.balance)])) },
      { name: '08-appeals.csv', data: csv(['Title', 'Details', 'Ends', 'Closed', 'Fund'], campaigns.map((c) => [c.title, c.description, c.endsAt, c.closed ? 'yes' : 'no', fundName(c.fund)])) },
      { name: '09-notices.csv', data: csv(['Date', 'Title', 'Message', 'Pinned'], notices.map((n) => [n.date, n.title, n.body, n.pinned ? 'yes' : 'no'])) },
      {
        name: '10-change-history.csv',
        data: csv(
          ['Time (Asia/Dhaka)', 'Who', 'Role', 'Action', 'Item', 'Changes', 'Reason'],
          history.map((a) => [
            time.format(a.at), a.actor?.name ?? '', a.actor?.role ?? '', a.action, [a.entity?.type, a.entity?.label].filter(Boolean).join(': '),
            (a.changes ?? []).map((c) => `${c.field}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`).join('; '), a.reason ?? '',
          ]),
        ),
      },
    ]
    await recordActivity(req, { communityId, action: 'data.exported', actor: actorOf(req), meta: { files: files.length, members: members.length, payments: payments.length, gifts: gifts.length, expenses: expenses.length } })
    const day = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', `attachment; filename="${community.slug}-data-${day}.zip"`)
    res.setHeader('Cache-Control', 'no-store')
    res.send(zipFiles(files))
  })
  return r
}
