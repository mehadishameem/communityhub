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
import { Payment, Donation } from '../src/models/Money.js'
import { BloodDonor } from '../src/models/Blood.js'
import { hashPassword } from '../src/lib/password.js'
import { testApp } from './helpers.js'

const uri = process.env.TEST_MONGODB_URI
const app = testApp()
const PW = 'a-good-long-password-2026'
const G = '/api/v1/communities/gunaighor'
let gunaighor: Types.ObjectId

async function person(phone: string, role: 'owner' | 'admin' | 'treasurer' | 'member', memberId?: Types.ObjectId) {
  const user = await User.create({ name: role, phone, passwordHash: await hashPassword(PW) })
  await Membership.create({ communityId: gunaighor, userId: user._id, role, memberId })
  return user
}
async function tokenFor(phone: string) {
  const res = await request(app).post(`${G}/auth/login`).send({ phone, password: PW })
  expect(res.status).toBe(200)
  return `Bearer ${res.body.accessToken as string}`
}

describe.skipIf(!uri)('deleting a member (real database)', () => {
  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community, User, Membership, Session, Activity, ActivityChain, Member, Due, Payment, Donation, BloodDonor].map((m) => (m as typeof User).syncIndexes()))
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})))
    gunaighor = (await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor' }, logoText: 'GCF' }))._id
  })

  it('lets only the creator delete, and takes their dues and payments with them', async () => {
    await person('01700000001', 'owner')
    await person('01700000002', 'admin')
    await person('01700000003', 'treasurer')
    const owner = await tokenFor('01700000001')
    const admin = await tokenFor('01700000002')
    const treasurer = await tokenFor('01700000003')

    const created = await request(app).post(`${G}/members`).set('Authorization', owner).send({ name: 'Rahim', phone: '01799999999' })
    expect(created.status).toBe(201)
    const id = new Types.ObjectId(created.body.id as string)
    // Their own login, a dues month, a payment, a gift and a donor entry.
    await person('01799999999', 'member', id)
    const memberToken = await tokenFor('01799999999')
    await Due.collection.insertOne({ communityId: gunaighor, memberId: id, year: 2026, month: 1, amount: 10000, status: 'due' })
    await Payment.collection.insertOne({ communityId: gunaighor, memberId: id, amount: 10000, status: 'approved', paidAt: new Date() })
    await Donation.collection.insertOne({ communityId: gunaighor, memberId: id, donorName: 'Rahim', amount: 5000, status: 'approved' })
    await BloodDonor.collection.insertOne({ communityId: gunaighor, memberId: id, name: 'Rahim', phone: '01799999999', bloodGroup: 'O+' })

    // Admin and treasurer can't; nobody without a login can.
    expect((await request(app).delete(`${G}/members/${String(id)}`).set('Authorization', admin)).status).toBe(403)
    expect((await request(app).delete(`${G}/members/${String(id)}`).set('Authorization', treasurer)).status).toBe(403)
    expect((await request(app).delete(`${G}/members/${String(id)}`)).status).toBe(401)
    expect(await Member.countDocuments({ communityId: gunaighor, _id: id })).toBe(1)

    const res = await request(app).delete(`${G}/members/${String(id)}`).set('Authorization', owner)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, payments: 1 })
    expect(await Member.countDocuments({ communityId: gunaighor, _id: id })).toBe(0)
    expect(await Due.countDocuments({ communityId: gunaighor, memberId: id })).toBe(0)
    expect(await Payment.countDocuments({ communityId: gunaighor, memberId: id })).toBe(0)
    // The gift and the donor entry stay, no longer linked.
    expect(await Donation.countDocuments({ communityId: gunaighor, donorName: 'Rahim', memberId: { $exists: false } })).toBe(1)
    expect(await BloodDonor.countDocuments({ communityId: gunaighor, name: 'Rahim', memberId: { $exists: false } })).toBe(1)
    // Their login is closed and the change is in the history.
    expect((await Membership.findOne({ communityId: gunaighor, role: 'member' }).lean())!.status).toBe('removed')
    expect((await request(app).get(`${G}/members`).set('Authorization', memberToken)).status).not.toBe(200)
    expect(await Activity.countDocuments({ communityId: gunaighor, action: 'member.deleted' })).toBe(1)

    // Gone means gone.
    expect((await request(app).delete(`${G}/members/${String(id)}`).set('Authorization', owner)).status).toBe(404)
  })

  it('lets anyone who approves applications deny one', async () => {
    await person('01700000002', 'admin')
    await person('01700000003', 'treasurer')
    const admin = await tokenFor('01700000002')
    const treasurer = await tokenFor('01700000003')
    const app1 = await request(app).post(`${G}/members`).send({ name: 'Applicant', phone: '01788888888' })
    expect(app1.body.status).toBe('pending')
    expect((await request(app).delete(`${G}/members/${app1.body.id as string}`).set('Authorization', treasurer)).status).toBe(403)
    expect((await request(app).delete(`${G}/members/${app1.body.id as string}`).set('Authorization', admin)).status).toBe(200)
    expect(await Member.countDocuments({ communityId: gunaighor })).toBe(0)
    expect(await Activity.countDocuments({ communityId: gunaighor, action: 'member.join_denied' })).toBe(1)
  })
})
