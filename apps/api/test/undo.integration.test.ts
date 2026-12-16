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
import { Payment, Donation, Pledge, Expense, Notice, Fund, Campaign } from '../src/models/Money.js'
import { BloodDonor } from '../src/models/Blood.js'
import { hashPassword } from '../src/lib/password.js'
import { verifyChain } from '../src/modules/activity/record.js'
import { testApp } from './helpers.js'

const uri = process.env.TEST_MONGODB_URI
const app = testApp()
const PW = 'a-good-long-password-2026'
const G = '/api/v1/communities/gunaighor'
let gunaighor: Types.ObjectId
let owner: string
let admin: string

async function person(phone: string, role: 'owner' | 'admin' | 'treasurer' | 'member') {
  const user = await User.create({ name: role, phone, passwordHash: await hashPassword(PW) })
  await Membership.create({ communityId: gunaighor, userId: user._id, role })
}
async function tokenFor(phone: string) {
  const res = await request(app).post(`${G}/auth/login`).send({ phone, password: PW })
  expect(res.status).toBe(200)
  return `Bearer ${res.body.accessToken as string}`
}
/** The newest history record for this action, as the creator's list shows it. */
async function latest(action: string) {
  const res = await request(app).get(`${G}/activity`).query({ action }).set('Authorization', owner)
  expect(res.status).toBe(200)
  return res.body.items[0] as { id: string; undo?: string }
}
const undo = (id: string, who = owner) => request(app).post(`${G}/activity/${id}/undo`).set('Authorization', who)

describe.skipIf(!uri)('undoing changes from the history (real database)', () => {
  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community, User, Membership, Session, Activity, ActivityChain, Member, Due, Payment, Donation, Pledge, Expense, Notice, Fund, Campaign, BloodDonor].map((m) => (m as typeof User).syncIndexes()))
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})))
    gunaighor = (await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor' }, logoText: 'GCF', monthlyDue: 10000, duesFrom: '2026-01' }))._id
    await person('01700000001', 'owner')
    await person('01700000002', 'admin')
    owner = await tokenFor('01700000001')
    admin = await tokenFor('01700000002')
  })

  it('puts back an edit, only for the creator, only once, and refuses when changed again', async () => {
    const m = await request(app).post(`${G}/members`).set('Authorization', admin).send({ name: 'Rahim', phone: '01799999999', village: 'North' })
    const id = m.body.id as string
    await request(app).patch(`${G}/members/${id}`).set('Authorization', admin).send({ village: 'South' })
    const rec = await latest('member.updated')
    expect(rec.undo).toBe('available')

    // Admins see no button and can't call it.
    const asAdmin = await request(app).get(`${G}/activity`).query({ action: 'member.updated' }).set('Authorization', admin)
    expect(asAdmin.body.items[0].undo).toBeUndefined()
    expect((await undo(rec.id, admin)).status).toBe(403)

    expect((await undo(rec.id)).status).toBe(200)
    expect((await Member.findOne({ communityId: gunaighor, _id: id }).lean())!.village).toBe('North')
    expect((await latest('member.updated')).undo).toBe('done')
    expect((await undo(rec.id)).status).toBe(400)
    const undone = await Activity.findOne({ communityId: gunaighor, action: 'member.updated.undone' }).lean()
    expect(undone?.meta).toMatchObject({ undoOf: rec.id })

    // A newer change blocks undoing an older one.
    await request(app).patch(`${G}/members/${id}`).set('Authorization', admin).send({ village: 'East' })
    const older = await latest('member.updated')
    await request(app).patch(`${G}/members/${id}`).set('Authorization', admin).send({ village: 'West' })
    expect((await undo(older.id)).status).toBe(409)
    expect((await Member.findOne({ communityId: gunaighor, _id: id }).lean())!.village).toBe('West')

    expect((await verifyChain(gunaighor)).ok).toBe(true)
  })

  it('reverses a recorded payment so the months are owed again, and can confirm it again', async () => {
    const m = await request(app).post(`${G}/members`).set('Authorization', owner).send({ name: 'Karim', phone: '01788888888' })
    const memberId = m.body.id as string
    const due = await Due.findOne({ communityId: gunaighor, memberId }).lean()
    expect(due).toBeTruthy()
    const p = await request(app).post(`${G}/payments`).set('Authorization', admin).send({ memberId, dueIds: [String(due!._id)] })
    expect(p.status).toBe(201)
    expect((await undo((await latest('payment.recorded')).id)).status).toBe(200)
    expect((await Payment.findOne({ communityId: gunaighor, _id: p.body.id }).lean())!.status).toBe('reversed')
    expect((await Due.findOne({ communityId: gunaighor, _id: due!._id }).lean())!.status).toBe('due')

    // Undoing the undo is not offered; but undoing a reversal is.
    await request(app).post(`${G}/payments/${p.body.id as string}/reverse`).set('Authorization', admin).send({ reason: 'test again' }).expect(400)
    const rev = await Activity.findOne({ communityId: gunaighor, action: 'payment.recorded.undone' }).lean()
    expect((await undo(String(rev!._id))).status).toBe(400)
  })

  it('brings back a removed notice and blood donor, and removes a new notice', async () => {
    const n = await request(app).post(`${G}/notices`).set('Authorization', admin).send({ title: 'Meeting' })
    await request(app).delete(`${G}/notices/${n.body.id as string}`).set('Authorization', admin)
    expect((await undo((await latest('notice.deleted')).id)).status).toBe(200)
    expect((await Notice.findOne({ communityId: gunaighor, _id: n.body.id }).lean())!.title).toBe('Meeting')
    expect((await undo((await latest('notice.created')).id)).status).toBe(200)
    expect(await Notice.countDocuments({ communityId: gunaighor })).toBe(0)

    const d = await request(app).post(`${G}/blood/donors`).set('Authorization', admin).send({ name: 'Donor', phone: '01711111111', bloodGroup: 'A+' })
    expect(d.status).toBe(201)
    await request(app).delete(`${G}/blood/donors/${d.body.id as string}`).set('Authorization', admin)
    expect((await undo((await latest('blood.donor_removed')).id)).status).toBe(200)
    expect(await BloodDonor.countDocuments({ communityId: gunaighor, phone: '01711111111' })).toBe(1)
  })

  it('puts settings back and restores a team role', async () => {
    await request(app).patch(`${G}/settings`).set('Authorization', admin).send({ monthlyDue: 20000 }).expect(200)
    expect((await undo((await latest('settings.updated')).id)).status).toBe(200)
    expect((await Community.findById(gunaighor).lean())!.monthlyDue).toBe(10000)

    await person('01700000003', 'treasurer')
    const t = await Membership.findOne({ communityId: gunaighor, role: 'treasurer' }).lean()
    await request(app).patch(`${G}/team/${String(t!._id)}`).set('Authorization', owner).send({ role: 'admin' }).expect(200)
    expect((await undo((await latest('team.role_changed')).id)).status).toBe(200)
    expect((await Membership.findOne({ communityId: gunaighor, _id: t!._id }).lean())!.role).toBe('treasurer')
  })
})
