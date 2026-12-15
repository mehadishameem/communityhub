import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import mongoose, { Types } from 'mongoose'
import { connectDb, disconnectDb } from '../src/db.js'
import { Community } from '../src/models/Community.js'
import { User } from '../src/models/User.js'
import { Membership } from '../src/models/Membership.js'
import { Session } from '../src/models/Session.js'
import { Activity, ActivityChain } from '../src/models/Activity.js'
import { Member, Due } from '../src/models/Member.js'
import { Payment, Donation, Pledge, Expense, Fund, Campaign, Notice, Receipt } from '../src/models/Money.js'
import { hashPassword } from '../src/lib/password.js'
import { thisMonthBD } from '../src/lib/dates.js'
import { verifyChain } from '../src/modules/activity/record.js'
import { testApp } from './helpers.js'
import { useFileStore } from '../src/lib/files.js'

const uri = process.env.TEST_MONGODB_URI
const app = testApp()
const PW = 'a-good-long-password-2026'
const G = '/api/v1/communities/gunaighor'

let gunaighor: Types.ObjectId
let other: Types.ObjectId

async function person(name: string, phone: string, role: 'owner' | 'admin' | 'treasurer' | 'member', communityId = gunaighor, memberId?: Types.ObjectId) {
  const user = await User.create({ name, phone, passwordHash: await hashPassword(PW) })
  await Membership.create({ communityId, userId: user._id, role, memberId })
  return user
}

async function tokenFor(phone: string, slug = 'gunaighor') {
  const res = await request(app).post(`/api/v1/communities/${slug}/auth/login`).send({ phone, password: PW })
  expect(res.status).toBe(200)
  return `Bearer ${res.body.accessToken as string}`
}

const as = (token: string) => ({
  get: (path: string) => request(app).get(G + path).set('Authorization', token),
  post: (path: string, body: object = {}) => request(app).post(G + path).set('Authorization', token).send(body),
  patch: (path: string, body: object) => request(app).patch(G + path).set('Authorization', token).send(body),
  del: (path: string) => request(app).delete(G + path).set('Authorization', token),
})
const visitor = {
  get: (path: string) => request(app).get(G + path),
  post: (path: string, body: object) => request(app).post(G + path).send(body),
}

describe.skipIf(!uri)('community data APIs (real database)', () => {
  let owner: string
  let treasurer: string
  let memberToken: string
  let rahim: Types.ObjectId

  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community, User, Membership, Session, Activity, ActivityChain, Member, Due, Payment, Donation, Pledge, Expense, Fund, Campaign, Notice, Receipt].map((m) => (m as typeof User).syncIndexes()))
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })

  beforeEach(async () => {
    // Raw deletes: they skip the activity log's "no delete" rule, which is only for the app.
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})))
    gunaighor = (await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor', bn: 'গুনাইঘর' }, logoText: 'GCF', monthlyDue: 50000 }))._id
    other = (await Community.create({ slug: 'rupganj', name: { en: 'Rupganj' } }))._id
    rahim = (await Member.create({ communityId: gunaighor, name: 'রহিম উদ্দিন', phone: '01711111111', memberNo: 'GCF-001', joinedAt: '2025-01-01', type: 'permanent', status: 'active' }))._id
    await person('Owner', '01700000001', 'owner')
    await person('Treasurer', '01700000002', 'treasurer')
    await person('Rahim', '01711111111', 'member', gunaighor, rahim)
    ;[owner, treasurer, memberToken] = await Promise.all([tokenFor('01700000001'), tokenFor('01700000002'), tokenFor('01711111111')])
  })

  it('serves the public profile with defaults, and lets only admins change settings', async () => {
    const pub = await visitor.get('/public')
    expect(pub.status).toBe(200)
    expect(pub.body).toMatchObject({ slug: 'gunaighor', monthlyDue: 50000, visibility: { contributions: 'public', finances: 'public' } })
    expect(pub.body.content.headline.en).toBe('Gunaighor')

    // Visitors' copies of shared pages may be cached briefly; logged-in answers never are.
    expect(pub.headers['cache-control']).toContain('s-maxage=30')
    expect((await as(owner).get('/public')).headers['cache-control']).toBe('private, no-store')
    expect((await visitor.get('/members')).headers['cache-control']).toBe('private, no-store')

    expect((await as(treasurer).patch('/settings', { monthlyDue: 1 })).status).toBe(403)
    expect((await as(owner).patch('/settings', { brand: 'red' })).status).toBe(400)
    const res = await as(owner).patch('/settings', { monthlyDue: 60000, contact: { phones: [{ name: 'সভাপতি', number: '01700000001' }], email: '', address: 'গুনাইঘর', hours: '' } })
    expect(res.status).toBe(200)
    expect(res.body.monthlyDue).toBe(60000)

    const log = await Activity.findOne({ communityId: gunaighor, action: 'settings.updated' }).lean()
    expect(log!.changes).toEqual(expect.arrayContaining([{ field: 'monthlyDue', before: 50000, after: 60000 }]))
  })

  it('adds members with numbers and this month’s due, and handles join requests', async () => {
    const add = await as(owner).post('/members', { name: 'করিম', phone: '01722222222', type: 'permanent' })
    expect(add.status).toBe(201)
    expect(add.body).toMatchObject({ name: 'করিম', memberNo: 'GCF-002', status: 'active', phone: '01722222222' })
    const { year, month } = thisMonthBD()
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: add.body.id, year, month, amount: 50000 })).toBe(1)

    // The public join form: pending, needs a phone, no number yet.
    expect((await visitor.post('/members', { name: 'নতুন' })).status).toBe(400)
    const join = await visitor.post('/members', { name: 'নতুন', phone: '01733333333', status: 'active' })
    expect(join.body).toMatchObject({ status: 'pending', memberNo: '' })

    // Visitors see active members' names, never phone numbers.
    const list = await visitor.get('/members')
    expect(list.body.map((m: { name: string }) => m.name)).toEqual(['রহিম উদ্দিন', 'করিম'])
    expect(list.body[0].phone).toBeUndefined()
    // The member sees their own phone; staff see everyone, pending included.
    expect((await as(memberToken).get('/members')).body.find((m: { id: string }) => m.id === String(rahim)).phone).toBe('01711111111')
    expect((await as(owner).get('/members')).body).toHaveLength(3)

    expect((await as(treasurer).patch(`/members/${join.body.id}`, { status: 'active' })).status).toBe(403)
    const approved = await as(owner).patch(`/members/${join.body.id}`, { status: 'active' })
    expect(approved.body).toMatchObject({ status: 'active', memberNo: 'GCF-003' })
    expect(await Activity.exists({ communityId: gunaighor, action: 'member.approved' })).toBeTruthy()
  })

  it('records dues payments: treasurer counts at once, a member’s own report waits for approval', async () => {
    const dues = (await as(treasurer).get(`/dues?memberId=${rahim}`)).body as { id: string; status: string }[]
    expect(dues).toHaveLength(1)
    // Monthly dues go into the fund chosen in Settings (here: a permanent members' fund).
    const duesFund = await as(owner).post('/funds', { name: 'স্থায়ী সদস্য তহবিল' })
    expect((await as(owner).patch('/settings', { duesFund: 'nope' })).status).toBe(400)
    expect((await as(owner).patch('/settings', { duesFund: duesFund.body.id })).body.duesFund).toBe(duesFund.body.id)

    // A member can only report their own payment, and needs the bKash transaction ID.
    const otherMember = await Member.create({ communityId: gunaighor, name: 'অন্য', joinedAt: '2025-01-01', status: 'active' })
    expect((await as(memberToken).post('/payments', { memberId: String(otherMember._id), dueIds: [dues[0]!.id], asMember: true })).status).toBe(403)
    expect((await as(memberToken).post('/payments', { memberId: String(rahim), dueIds: [dues[0]!.id], method: 'bkash', asMember: true })).status).toBe(400)
    const mine = await as(memberToken).post('/payments', { memberId: String(rahim), dueIds: [dues[0]!.id], method: 'bkash', txnRef: 'TX1', asMember: true })
    expect(mine.body).toMatchObject({ status: 'submitted', amount: 50000, recordedBy: 'Rahim', fund: duesFund.body.id })
    expect((await Due.findOne({ communityId: gunaighor, _id: dues[0]!.id }))!.status).toBe('due')

    // Members can't approve; the treasurer can.
    expect((await as(memberToken).post(`/payments/${mine.body.id}/approve`)).status).toBe(403)
    const ok = await as(treasurer).post(`/payments/${mine.body.id}/approve`)
    expect(ok.body.status).toBe('approved')
    expect((await Due.findOne({ communityId: gunaighor, _id: dues[0]!.id }))!.status).toBe('paid')
    expect((await as(treasurer).post(`/payments/${mine.body.id}/approve`)).status).toBe(400)

    // Paying the same month again is refused.
    expect((await as(treasurer).post('/payments', { memberId: String(rahim), dueIds: [dues[0]!.id] })).status).toBe(400)

    // The member sees only their own payments; visitors none.
    expect((await as(memberToken).get('/payments')).body).toHaveLength(1)
    expect((await visitor.get('/payments')).status).toBe(401)

    const record = await Activity.findOne({ communityId: gunaighor, action: 'payment.approved' }).lean()
    expect(record!.changes).toEqual(expect.arrayContaining([{ field: 'status', before: 'submitted', after: 'approved' }]))
  })

  it('keeps gifts reported on the website hidden until a treasurer confirms them', async () => {
    const appeal = await as(owner).post('/campaigns', { title: 'শীতবস্ত্র', goal: 10000000, endsAt: '2099-01-31' })
    expect(appeal.status).toBe(201)

    expect((await visitor.post('/donations', { amount: 100000, method: 'bkash' })).status).toBe(400)
    const gift = await visitor.post('/donations', { donorName: 'প্রবাসী ভাই', phone: '01744444444', amount: 100000, method: 'bkash', txnRef: 'BK123', campaignId: appeal.body.id })
    expect(gift.body.status).toBe('submitted')
    expect((await visitor.get('/donations')).body).toHaveLength(0)
    expect((await visitor.get('/campaigns')).body[0].raised).toBe(0)

    await as(treasurer).post(`/donations/${gift.body.id}/approve`)
    const shown = (await visitor.get('/donations')).body
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ donorName: 'প্রবাসী ভাই', amount: 100000 })
    expect(shown[0].phone).toBeUndefined()
    expect(shown[0].txnRef).toBeUndefined()
    expect((await visitor.get('/campaigns')).body[0].raised).toBe(100000)

    // A treasurer's own entry counts straight away; "anonymous" hides the name.
    const anon = await as(treasurer).post('/donations', { donorName: 'X', amount: 5000, method: 'cash', anonymous: true })
    expect(anon.body).toMatchObject({ status: 'approved', donorName: 'নাম প্রকাশে অনিচ্ছুক' })

    // A member's anonymous gift stays anonymous on the public list: no member link, no private note.
    const mineAnon = await as(memberToken).post('/donations', { memberId: String(rahim), amount: 2000, method: 'bkash', txnRef: 'BK77', anonymous: true, note: 'for my late father' })
    await as(treasurer).post(`/donations/${mineAnon.body.id}/approve`)
    const listed = (await visitor.get('/donations')).body.find((g: { id: string }) => g.id === mineAnon.body.id)
    expect(listed).toMatchObject({ anonymous: true, donorName: 'নাম প্রকাশে অনিচ্ছুক', amount: 2000 })
    expect(listed.memberId).toBeUndefined()
    expect(listed.note).toBeUndefined()
    expect((await as(treasurer).get('/donations')).body.find((g: { id: string }) => g.id === mineAnon.body.id)).toMatchObject({ memberId: String(rahim), note: 'for my late father' })
  })

  it('tracks promises until paid, in parts, and counts only money received', async () => {
    const p = await visitor.post('/pledges', { donorName: 'করিম সাহেব', amount: 50000 })
    expect(p.body).toMatchObject({ status: 'pending', paid: 0 })
    expect((await visitor.post(`/pledges/${p.body.id}/pay`, { amount: 1 })).status).toBe(401)
    expect((await as(treasurer).post(`/pledges/${p.body.id}/pay`, { amount: 60000 })).status).toBe(400)
    const part = await as(treasurer).post(`/pledges/${p.body.id}/pay`, { amount: 20000 })
    expect(part.body).toMatchObject({ status: 'partial', paid: 20000 })
    const rest = await as(treasurer).post(`/pledges/${p.body.id}/pay`, {})
    expect(rest.body).toMatchObject({ status: 'paid', paid: 50000 })
    expect(await Donation.countDocuments({ communityId: gunaighor, pledgeId: p.body.id, status: 'approved' })).toBe(2)
    expect((await as(treasurer).post(`/pledges/${p.body.id}/cancel`)).status).toBe(400)

    const q = await visitor.post('/pledges', { donorName: 'অন্য', amount: 1000 })
    expect((await as(treasurer).post(`/pledges/${q.body.id}/cancel`)).body.status).toBe('cancelled')
    const summary = (await visitor.get('/reports/summary')).body
    expect(summary).toMatchObject({ donations: 50000, pledgedOutstanding: 0 })
  })

  it('lets only the creator delete a payment or a gift, putting the months and totals back', async () => {
    const balance = async () => ((await visitor.get('/funds')).body as { id: string; balance: number }[]).find((f) => f.id === 'general')!.balance
    const [due] = (await as(treasurer).get(`/dues?memberId=${rahim}`)).body as { id: string; status: string }[]
    const pay = await as(treasurer).post('/payments', { memberId: String(rahim), dueIds: [due!.id], method: 'cash', paidAt: '2026-01-05' })
    const gift = await as(treasurer).post('/donations', { donorName: 'দাতা', amount: 5000, method: 'cash' })
    expect(await balance()).toBe(55000)

    expect((await as(treasurer).del(`/payments/${pay.body.id}`)).status).toBe(403)
    expect((await as(treasurer).del(`/donations/${gift.body.id}`)).status).toBe(403)
    expect((await as(owner).del(`/payments/${pay.body.id}`)).status).toBe(200)
    expect((await as(owner).del(`/donations/${gift.body.id}`)).status).toBe(200)

    expect(await balance()).toBe(0)
    const after = (await as(treasurer).get(`/dues?memberId=${rahim}`)).body as { id: string; status: string }[]
    expect(after.find((d) => d.id === due!.id)!.status).toBe('due')
    expect(await Payment.countDocuments({ communityId: gunaighor })).toBe(0)
    expect(await Activity.countDocuments({ communityId: gunaighor, action: { $in: ['payment.deleted', 'donation.deleted'] } })).toBe(2)
    expect((await as(owner).del(`/payments/${pay.body.id}`)).status).toBe(404)
  })

  it('corrects mistakes: payments and gifts are edited or reversed with a reason, never deleted', async () => {
    const balance = async () => ((await visitor.get('/funds')).body as { id: string; balance: number }[]).find((f) => f.id === 'general')!.balance
    const [due] = (await as(treasurer).get(`/dues?memberId=${rahim}`)).body as { id: string }[]
    const pay = await as(treasurer).post('/payments', { memberId: String(rahim), dueIds: [due!.id], method: 'cash', paidAt: '2026-01-05' })
    expect(await balance()).toBe(50000)

    // Fixing details keeps the payment; changing to bKash needs the transaction ID.
    expect((await as(memberToken).patch(`/payments/${pay.body.id}`, { paidAt: '2026-01-06' })).status).toBe(403)
    // Older names map to mobile banking; a treasurer's entry doesn't need the transaction ID.
    expect((await as(treasurer).patch(`/payments/${pay.body.id}`, { method: 'bkash' })).body.method).toBe('mobile')
    expect((await as(treasurer).patch(`/payments/${pay.body.id}`, { memberId: String(rahim) })).status).toBe(400)
    const fixed = await as(treasurer).patch(`/payments/${pay.body.id}`, { method: 'bkash', txnRef: 'BK9', paidAt: '2026-01-06', reason: 'wrong date' })
    expect(fixed.body).toMatchObject({ method: 'mobile', txnRef: 'BK9', paidAt: '2026-01-06', amount: 50000 })
    expect((await Activity.findOne({ communityId: gunaighor, action: 'payment.updated' }).lean())!.reason).toBe('wrong date')

    // Reversing needs a reason; the month is owed again and the money leaves the totals.
    expect((await as(treasurer).post(`/payments/${pay.body.id}/reverse`)).status).toBe(400)
    const rev = await as(treasurer).post(`/payments/${pay.body.id}/reverse`, { reason: 'entered for the wrong member' })
    expect(rev.body).toMatchObject({ status: 'reversed', reverseReason: 'entered for the wrong member' })
    expect((await Due.findOne({ communityId: gunaighor, _id: due!.id }))!.status).toBe('due')
    expect(await balance()).toBe(0)
    expect((await as(treasurer).post(`/payments/${pay.body.id}/reverse`, { reason: 'again please' })).status).toBe(400)
    expect((await as(treasurer).patch(`/payments/${pay.body.id}`, { paidAt: '2026-01-07' })).status).toBe(400)
    expect(await Payment.countDocuments({ communityId: gunaighor })).toBe(1)

    // A month can be waived (with a reason) and brought back; a paid month cannot.
    expect((await as(treasurer).post(`/dues/${due!.id}/edit`, { action: 'waive' })).status).toBe(400)
    expect((await as(treasurer).post(`/dues/${due!.id}/edit`, { action: 'waive', reason: 'was sick' })).body).toMatchObject({ status: 'waived', note: 'was sick' })
    // The reason is private: visitors see the month as waived, but not why.
    const seen = (await visitor.get('/dues')).body.find((d: { id: string }) => d.id === due!.id)
    expect(seen).toMatchObject({ status: 'waived' })
    expect(seen.note).toBeUndefined()
    expect((await as(treasurer).get('/dues')).body.find((d: { id: string }) => d.id === due!.id).note).toBe('was sick')
    expect((await as(treasurer).post(`/dues/${due!.id}/edit`, { action: 'unwaive' })).body.status).toBe('due')
    expect((await as(treasurer).post(`/dues/${due!.id}/edit`, { action: 'amount', amount: 30000, reason: 'half rate' })).body.amount).toBe(30000)

    // Advance: refused while earlier months are owed; then adds future months already paid.
    expect((await as(treasurer).post('/dues/advance', { memberId: String(rahim), months: 2 })).status).toBe(400)
    await as(treasurer).post('/payments', { memberId: String(rahim), dueIds: [due!.id] })
    const adv = await as(treasurer).post('/dues/advance', { memberId: String(rahim), months: 2 })
    expect(adv.status).toBe(201)
    expect(adv.body).toMatchObject({ status: 'approved', amount: 100000 })
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: rahim, advance: true, status: 'paid' })).toBe(2)
    expect(await balance()).toBe(130000)
    // Reversing an advance removes those future months instead of leaving them owed.
    await as(treasurer).post(`/payments/${adv.body.id}/reverse`, { reason: 'money returned' })
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: rahim, advance: true })).toBe(0)
    expect(await balance()).toBe(30000)
    const supporter = await Member.create({ communityId: gunaighor, name: 'সমর্থক', joinedAt: '2025-01-01', type: 'supporter', status: 'active' })
    expect((await as(treasurer).post('/dues/advance', { memberId: String(supporter._id), months: 1 })).status).toBe(400)

    // Gifts: edit details, and reversing one paid against a promise puts the promise back.
    const gift = await as(treasurer).post('/donations', { donorName: 'করিম', amount: 10000, method: 'cash' })
    const edited = await as(treasurer).patch(`/donations/${gift.body.id}`, { amount: 12000, donorName: 'করিম সাহেব', reason: 'typo' })
    expect(edited.body).toMatchObject({ amount: 12000, donorName: 'করিম সাহেব' })
    expect((await as(treasurer).patch(`/donations/${gift.body.id}`, { anonymous: true })).body.donorName).toBe('নাম প্রকাশে অনিচ্ছুক')
    expect(await balance()).toBe(42000)
    expect((await as(treasurer).post(`/donations/${gift.body.id}/reverse`, { reason: 'counted twice' })).body.status).toBe('reversed')
    expect(await balance()).toBe(30000)
    expect((await visitor.get('/donations')).body).toHaveLength(0)

    const promise = await as(treasurer).post('/pledges', { donorName: 'জামাল', amount: 50000 })
    await as(treasurer).post(`/pledges/${promise.body.id}/pay`, { amount: 20000 })
    const part = await Donation.findOne({ communityId: gunaighor, pledgeId: promise.body.id }).lean()
    expect((await as(treasurer).patch(`/donations/${part!._id}`, { amount: 60000 })).status).toBe(400)
    await as(treasurer).patch(`/donations/${part!._id}`, { amount: 25000 })
    expect((await Pledge.findOne({ communityId: gunaighor, _id: promise.body.id }))!.paid).toBe(25000)
    await as(treasurer).post(`/donations/${part!._id}/reverse`, { reason: 'bounced' })
    expect(await Pledge.findOne({ communityId: gunaighor, _id: promise.body.id }).lean()).toMatchObject({ paid: 0, status: 'pending' })
    expect(await verifyChain(gunaighor)).toMatchObject({ ok: true })
  })

  it('starts a member\'s dues when they start paying, not from the community start', async () => {
    const now = thisMonthBD()
    const back = now.month > 3 ? `${now.year}-${String(now.month - 3).padStart(2, '0')}` : `${now.year - 1}-${String(now.month + 9).padStart(2, '0')}`
    await as(owner).patch('/settings', { duesFrom: back })
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: rahim })).toBe(4)
    // A supporter made permanent today owes from this month only.
    const s = await Member.create({ communityId: gunaighor, name: 'সমর্থক', joinedAt: '2025-01-01', type: 'supporter', status: 'active' })
    const made = await as(owner).patch(`/members/${s._id}`, { type: 'permanent' })
    expect(made.body.duesSince).toBeTruthy()
    await as(owner).get('/dues')
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: s._id })).toBe(1)
    // Moving the community start later removes unpaid months before it, but keeps paid ones.
    const dues = (await as(treasurer).get(`/dues?memberId=${rahim}`)).body as { id: string; year: number; month: number }[]
    await as(treasurer).post('/payments', { memberId: String(rahim), dueIds: [dues[0]!.id] })
    const later = `${now.year}-${String(now.month).padStart(2, '0')}`
    await as(owner).patch('/settings', { duesFrom: later })
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: rahim })).toBe(2)
    // Unpaid months from any year can be listed.
    expect((await as(treasurer).get(`/dues?memberId=${rahim}&status=due`)).body).toHaveLength(1)
  })

  it('manages funds, expenses and balances', async () => {
    expect((await visitor.get('/funds')).body).toEqual([{ id: 'general', name: 'সাধারণ তহবিল', balance: 0 }])
    const zakat = await as(owner).post('/funds', { name: 'যাকাত তহবিল' })
    expect(zakat.status).toBe(201)
    expect((await as(owner).post('/funds', { name: 'যাকাত তহবিল' })).status).toBe(400)
    expect((await as(owner).patch(`/funds/${zakat.body.id}`, { name: 'যাকাত' })).body.name).toBe('যাকাত')

    await as(treasurer).post('/donations', { donorName: 'দাতা', amount: 300000, method: 'cash', fund: zakat.body.id })
    expect((await as(treasurer).post('/expenses', { title: 'কম্বল', date: '2026-12-01', amount: 100000, fund: 'nope' })).status).toBe(400)
    expect((await as(memberToken).post('/expenses', { title: 'কম্বল', date: '2026-12-01', amount: 100000 })).status).toBe(403)
    const exp = await as(treasurer).post('/expenses', { title: 'কম্বল', date: '2026-12-01', amount: 100000, fund: zakat.body.id })
    expect(exp.body).toMatchObject({ title: 'কম্বল', createdBy: 'Treasurer' })

    const funds = (await visitor.get('/funds')).body as { id: string; balance: number }[]
    expect(funds.find((f) => f.id === zakat.body.id)!.balance).toBe(200000)
    expect((await as(owner).del(`/funds/${zakat.body.id}`)).status).toBe(400)
    expect((await as(owner).del('/funds/general')).status).toBe(400)
    // Money in hand counts every year, not only this one.
    await as(treasurer).post('/donations', { donorName: 'পুরনো', amount: 10000, method: 'cash', date: '2024-06-01' })
    const sum = (await visitor.get('/reports/summary?year=2026')).body
    expect(sum.allTime).toEqual({ collected: 0, donations: 310000, spent: 100000, balance: 210000, outstanding: expect.any(Number) })
    expect(sum.balance).toBe(210000)
    // Receipts: real PDF/JPG/PNG only, anyone who can see finances can open them.
    const pdf = Buffer.from('%PDF-1.4\n% test receipt\n%%EOF\n')
    const put = (token: string, body: Buffer) => request(app).put(`${G}/expenses/${exp.body.id}/receipt?name=eid.pdf`).set('Authorization', token).set('Content-Type', 'application/pdf').send(body)
    expect((await put(memberToken, pdf)).status).toBe(403)
    expect((await put(treasurer, Buffer.from('<html>not a pdf</html>'))).status).toBe(400)
    expect((await put(treasurer, pdf)).body).toMatchObject({ ok: true, name: 'eid.pdf' })
    const file = await request(app).get(`${G}/expenses/${exp.body.id}/receipt`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = []
      res.on('data', (c: Buffer) => chunks.push(c))
      res.on('end', () => cb(null, Buffer.concat(chunks)))
    })
    expect(file.status).toBe(200)
    expect(file.headers['content-type']).toBe('application/pdf')
    expect(Buffer.compare(file.body as Buffer, pdf)).toBe(0)
    expect((await visitor.get('/expenses')).body.find((e: { id: string }) => e.id === exp.body.id)).toMatchObject({ hasReceipt: true, receiptName: 'eid.pdf' })
    expect(await Activity.exists({ communityId: gunaighor, action: 'expense.receipt_attached' })).toBeTruthy()

    // With external storage (Cloudflare R2), the file goes there and the database keeps only its details.
    const kept = new Map<string, Buffer>()
    useFileStore({ put: async (k, d) => void kept.set(k, d), get: async (k) => kept.get(k) ?? null })
    try {
      const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-body')])
      const up = await request(app).put(`${G}/expenses/${exp.body.id}/receipt?name=photo.png`).set('Authorization', treasurer).set('Content-Type', 'image/png').send(png)
      expect(up.status).toBe(200)
      expect(kept.size).toBe(1)
      const row = await Receipt.findOne({ communityId: gunaighor }).select('+data').lean()
      expect(row?.storageKey).toBeTruthy()
      expect(row?.data).toBeUndefined()
      const back = await request(app).get(`${G}/expenses/${exp.body.id}/receipt`).buffer(true).parse((res, cb) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => cb(null, Buffer.concat(chunks)))
      })
      expect(back.headers['content-type']).toBe('image/png')
      expect(Buffer.compare(back.body as Buffer, png)).toBe(0)
    } finally {
      useFileStore(null)
    }

    // Dues can start from a past month: every month from then is added once, for permanent members.
    const before = await Due.countDocuments({ communityId: gunaighor, memberId: rahim })
    const now = thisMonthBD()
    const back = now.month > 2 ? `${now.year}-${String(now.month - 2).padStart(2, '0')}` : `${now.year - 1}-${String(now.month + 10).padStart(2, '0')}`
    await Member.updateOne({ communityId: gunaighor, _id: rahim }, { $set: { joinedAt: '2020-01-01' } })
    expect((await as(owner).patch('/settings', { duesFrom: back })).body.duesFrom).toBe(back)
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: rahim })).toBe(Math.max(before, 3))
    expect((await as(owner).patch('/settings', { duesFrom: 'April' })).status).toBe(400)
    // Expenses can be corrected; the change is logged with before and after.
    expect((await as(memberToken).patch(`/expenses/${exp.body.id}`, { category: 'Relief' })).status).toBe(403)
    const fixed = await as(treasurer).patch(`/expenses/${exp.body.id}`, { category: 'Relief', description: 'শীতের কম্বল' })
    expect(fixed.body).toMatchObject({ category: 'Relief', description: 'শীতের কম্বল', amount: 100000 })
    expect((await Activity.findOne({ communityId: gunaighor, action: 'expense.updated' }).lean())!.changes).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'category', after: 'Relief' })]))
    const spare = await as(owner).post('/funds', { name: 'খালি' })
    expect((await as(owner).del(`/funds/${spare.body.id}`)).status).toBe(200)
  })

  it('hides contributions and finances from visitors when the community chooses "members only"', async () => {
    await as(owner).patch('/settings', { visibility: { contributions: 'members', finances: 'members' } })
    for (const path of ['/members', '/dues', '/donations', '/pledges', '/expenses', '/reports/summary']) {
      expect((await visitor.get(path)).status).toBe(401)
      expect((await as(memberToken).get(path)).status).toBe(200)
    }
    expect((await visitor.get('/public')).status).toBe(200)
    expect((await visitor.get('/notices')).status).toBe(200)
  })

  it('invites a treasurer by link; they set their own password and are logged in', async () => {
    expect((await as(treasurer).get('/team')).status).toBe(403)
    const inv = await as(owner).post('/team', { name: 'নাসিমা', phone: '01755555555', role: 'treasurer' })
    expect(inv.status).toBe(201)
    expect(inv.body).toMatchObject({ status: 'invited', role: 'treasurer' })
    const token = inv.body.inviteToken as string
    expect(token.length).toBeGreaterThan(20)
    expect((await as(owner).get('/team')).body.find((t: { id: string }) => t.id === inv.body.id).inviteToken).toBeUndefined()
    expect(await Membership.exists({ communityId: gunaighor, inviteHash: token })).toBeNull()

    const page = await visitor.get(`/invites/${token}`)
    expect(page.body).toMatchObject({ name: 'নাসিমা', role: 'treasurer', reset: false, existingAccount: false })
    expect((await visitor.post(`/invites/${token}`, { password: 'short' })).status).toBe(400)
    const joined = await visitor.post(`/invites/${token}`, { password: PW })
    expect(joined.body).toMatchObject({ name: 'নাসিমা', role: 'treasurer' })
    expect((await visitor.post(`/invites/${token}`, { password: PW })).status).toBe(404)
    expect((await as(`Bearer ${joined.body.accessToken}`).get('/payments')).status).toBe(200)

    // Removing them logs them out at once.
    const del = await as(owner).del(`/team/${inv.body.id}`)
    expect(del.status).toBe(200)
    expect((await as(`Bearer ${joined.body.accessToken}`).get('/payments')).status).toBe(401)
    expect(await Activity.exists({ communityId: gunaighor, action: 'team.removed' })).toBeTruthy()
  })

  it('stops admins from adding admins or touching the owner, and resets passwords by link', async () => {
    await person('Admin', '01700000003', 'admin')
    const admin = await tokenFor('01700000003')
    expect((await as(admin).post('/team', { name: 'X', phone: '01766666666', role: 'admin' })).status).toBe(403)
    const team = (await as(admin).get('/team')).body as { id: string; role: string }[]
    const ownerRow = team.find((t) => t.role === 'owner')!
    const treasurerRow = team.find((t) => t.role === 'treasurer')!
    expect((await as(admin).del(`/team/${ownerRow.id}`)).status).toBe(400)
    expect((await as(admin).patch(`/team/${treasurerRow.id}`, { role: 'admin' })).status).toBe(403)

    const link = await as(admin).post(`/team/${treasurerRow.id}/reset-link`)
    expect((await visitor.get(`/invites/${link.body.inviteToken}`)).body.reset).toBe(true)
    const done = await visitor.post(`/invites/${link.body.inviteToken}`, { password: 'another-long-password-1' })
    expect(done.status).toBe(200)
    // The old session is closed by the reset.
    expect((await as(treasurer).get('/payments')).status).toBe(401)
  })

  it('keeps every community’s data apart', async () => {
    await person('Rupganj owner', '01700000009', 'owner', other)
    const outsider = await tokenFor('01700000009', 'rupganj')
    expect((await as(outsider).get('/payments')).status).toBe(403)
    const n = await as(owner).post('/notices', { title: 'সভা', body: 'শুক্রবার' })
    expect(n.status).toBe(201)
    // Notices can be edited and deleted by admins, never by another community.
    expect((await as(outsider).patch(`/notices/${n.body.id}`, { title: 'x' })).status).toBe(403)
    expect((await as(owner).patch(`/notices/${n.body.id}`, { title: 'সভা (সংশোধিত)', pinned: true })).body).toMatchObject({ title: 'সভা (সংশোধিত)', pinned: true, body: 'শুক্রবার' })
    expect(await Activity.exists({ communityId: gunaighor, action: 'notice.updated' })).toBeTruthy()
    const theirs = await request(app).get('/api/v1/communities/rupganj/notices')
    expect(theirs.body).toHaveLength(0)
    const steal = await request(app).post(`/api/v1/communities/rupganj/payments/${new Types.ObjectId()}/approve`).set('Authorization', outsider)
    expect(steal.status).toBe(404)
  })

  it('lets only the owner download all data as one Excel workbook', async () => {
    await as(treasurer).post('/donations', { donorName: 'করিম, "ভাই"', amount: 12345, method: 'cash' })
    expect((await as(treasurer).get('/export.xlsx')).status).toBe(403)
    const res = await as(owner)
      .get('/export.xlsx')
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = []
        r.on('data', (c: Buffer) => chunks.push(c))
        r.on('end', () => cb(null, Buffer.concat(chunks)))
      })
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet')
    const zip = res.body as Buffer
    expect(zip.subarray(0, 4).toString('hex')).toBe('504b0304')
    const text = zip.toString('utf8')
    for (const f of ['xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet10.xml']) expect(text).toContain(f)
    for (const n of ['name="Members"', 'name="Gifts"', 'name="Change history"']) expect(text).toContain(n)
    expect(text).toContain('<t xml:space="preserve">করিম, &quot;ভাই&quot;</t>')
    expect(text).toContain('<v>123.45</v>')
    expect(await Activity.exists({ communityId: gunaighor, action: 'data.exported' })).toBeTruthy()
  })

  it('writes every change into an intact activity chain', async () => {
    await as(owner).post('/members', { name: 'করিম', type: 'supporter' })
    await as(owner).post('/notices', { title: 'সভা' })
    await as(treasurer).post('/expenses', { title: 'চা', date: '2026-12-01', amount: 5000 })
    const report = await verifyChain(gunaighor)
    expect(report.ok).toBe(true)
    expect(report.checked).toBeGreaterThanOrEqual(3)
    const actions = (await Activity.find({ communityId: gunaighor, seq: { $type: 'number' } } as Record<string, unknown>).sort({ seq: 1 }).lean()).map((a) => a.action)
    expect(actions).toEqual(['member.created', 'notice.created', 'expense.created'])
  })

  it('imports old-site data once: dry run first, then apply, and a second run changes nothing', async () => {
    const legacy = {
      source: 'oldsite',
      members: [{ id: 1, name: 'মো: মোতালিব' }, { id: 73, name: 'নাম প্রকাশে অনিচ্ছুক' }, { id: 76, name: 'রাজু' }, { id: 77, name: 'রাজু' }],
      payments: [
        { id: 15, memberId: 1, month: 'June', year: 2025, amount: '500.00', status: 'paid', date: null, addedBy: 'Shameem' },
        { id: 17, memberId: 73, month: 'June', year: 2025, amount: '1000.00', status: 'paid', date: null, addedBy: 'Shameem' },
        { id: 41, memberId: 76, month: 'March', year: 2026, amount: '200.00', status: 'pending', date: '2026-03-04', addedBy: 'mrhasan' },
      ],
      expenses: [{ title: 'ঈদ উপহার', date: '2025-07-06', amount: '18020.00', description: 'x', receipt: 'a.pdf', addedBy: 'shameem', createdAt: '2025-11-13 20:44:33' }],
      anonymousMemberIds: [73],
      merge: [{ from: 76, to: 77 }],
    }
    expect((await as(treasurer).post('/import/legacy', legacy)).status).toBe(403)
    const dry = await as(owner).post('/import/legacy', legacy)
    expect(dry.body).toMatchObject({ apply: false, problems: [], members: { toCreate: 2 }, gifts: { toCreate: 3, waitingForCheck: 1 }, expenses: { toCreate: 1 } })
    expect(await Donation.countDocuments({ communityId: gunaighor })).toBe(0)

    const done = await request(app).post(`${G}/import/legacy?apply=1`).set('Authorization', owner).send(legacy)
    expect(done.status).toBe(200)
    const members = await Member.find({ communityId: gunaighor, legacyId: { $exists: true } }).sort({ memberNo: 1 }).lean()
    expect(members.map((m) => [m.name, m.memberNo, m.type, m.joinedAt])).toEqual([['মো: মোতালিব', 'GCF-002', 'supporter', '2025-06-01'], ['রাজু', 'GCF-003', 'supporter', '2026-03-04']])
    const gifts = await Donation.find({ communityId: gunaighor }).lean()
    expect(gifts.find((g) => g.amount === 100000)).toMatchObject({ anonymous: true, donorName: 'নাম প্রকাশে অনিচ্ছুক', status: 'approved', date: '2025-06-01' })
    expect(gifts.find((g) => g.amount === 20000)).toMatchObject({ status: 'submitted', donorName: 'রাজু' })
    expect((await visitor.get('/expenses')).body[0]).toMatchObject({ amount: 1802000, receiptName: 'a.pdf' })
    expect(await Activity.exists({ communityId: gunaighor, action: 'data.imported' })).toBeTruthy()

    const again = await request(app).post(`${G}/import/legacy?apply=1`).set('Authorization', owner).send(legacy)
    expect(again.body).toMatchObject({ members: { toCreate: 0, alreadyImported: 2 }, gifts: { toCreate: 0 }, expenses: { toCreate: 0 } })
    expect(await Donation.countDocuments({ communityId: gunaighor })).toBe(3)
    expect((await verifyChain(gunaighor)).ok).toBe(true)
  })
})
