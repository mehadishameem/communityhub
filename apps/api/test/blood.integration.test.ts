import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import mongoose, { Types } from 'mongoose'
import { connectDb, disconnectDb } from '../src/db.js'
import { Community } from '../src/models/Community.js'
import { User } from '../src/models/User.js'
import { Membership } from '../src/models/Membership.js'
import { Session } from '../src/models/Session.js'
import { Activity, ActivityChain } from '../src/models/Activity.js'
import { Member } from '../src/models/Member.js'
import { BloodDonor } from '../src/models/Blood.js'
import { hashPassword } from '../src/lib/password.js'
import { todayBD } from '../src/lib/dates.js'
import { testApp } from './helpers.js'

const uri = process.env.TEST_MONGODB_URI
const app = testApp()
const PW = 'a-good-long-password-2026'
const G = '/api/v1/communities/gunaighor'
let gunaighor: Types.ObjectId

async function person(phone: string, role: 'owner' | 'treasurer' | 'member', communityId = gunaighor) {
  const user = await User.create({ name: role, phone, passwordHash: await hashPassword(PW) })
  await Membership.create({ communityId, userId: user._id, role })
}
async function tokenFor(phone: string, slug = 'gunaighor') {
  const res = await request(app).post(`/api/v1/communities/${slug}/auth/login`).send({ phone, password: PW })
  expect(res.status).toBe(200)
  return `Bearer ${res.body.accessToken as string}`
}
const as = (token: string | null) => {
  const s = <T extends request.Test>(t: T) => (token ? t.set('Authorization', token) : t)
  return {
    get: (p: string) => s(request(app).get(G + p)),
    post: (p: string, body: object = {}) => s(request(app).post(G + p)).send(body),
    patch: (p: string, body: object) => s(request(app).patch(G + p)).send(body),
    del: (p: string) => s(request(app).delete(G + p)),
  }
}
const daysAgo = (n: number) => {
  const d = new Date(`${todayBD()}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

describe.skipIf(!uri)('blood donor list (real database)', () => {
  let owner: string
  let treasurer: string
  let member: string
  const visitor = as(null)

  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community, User, Membership, Session, Activity, ActivityChain, Member, BloodDonor].map((m) => (m as typeof User).syncIndexes()))
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})))
    gunaighor = (await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor' }, logoText: 'GCF' }))._id
    await Community.create({ slug: 'rupganj', name: { en: 'Rupganj' } })
    await person('01700000001', 'owner')
    await person('01700000002', 'treasurer')
    await person('01711111111', 'member')
    ;[owner, treasurer, member] = await Promise.all([tokenFor('01700000001'), tokenFor('01700000002'), tokenFor('01711111111')])
  })

  it('takes offers from visitors as pending, and the committee approves them', async () => {
    expect((await visitor.post('/blood/donors', { name: 'নতুন', phone: '123', bloodGroup: 'O+' })).status).toBe(400)
    expect((await visitor.post('/blood/donors', { name: 'নতুন', phone: '01733333333', bloodGroup: 'C+' })).status).toBe(400)
    const offer = await visitor.post('/blood/donors', { name: 'নতুন', phone: '+8801733333333', bloodGroup: 'O+', note: 'sneaky', available: false })
    expect(offer.status).toBe(201)
    expect(offer.body).toMatchObject({ status: 'pending', available: true, canGive: true })
    expect(offer.body.phone).toBeUndefined()
    expect((await BloodDonor.findOne({ communityId: gunaighor, _id: offer.body.id }).lean())!).toMatchObject({ phone: '01733333333', note: '' })

    // Bangla digits from a phone keyboard, even with invisible joiners between them, are read as the number.
    const zw = '\u200c'
    const bn = await visitor.post('/blood/donors', { name: 'বাংলা', phone: [...'০১৯২২২২২২২২'].join(zw), bloodGroup: 'O+' })
    expect(bn.status).toBe(201)
    expect((await BloodDonor.findOne({ communityId: gunaighor, _id: bn.body.id }).lean())!.phone).toBe('01922222222')

    // Same phone again: refused.
    expect((await visitor.post('/blood/donors', { name: 'আবার', phone: '01733333333', bloodGroup: 'A+' })).status).toBe(409)

    // Pending offers are only seen by the committee.
    expect((await visitor.get('/blood/donors')).body).toEqual([])
    expect((await as(member).get('/blood/donors')).body).toEqual([])
    expect((await as(treasurer).get('/blood/donors')).body).toEqual([])
    expect((await as(owner).get('/blood/donors')).body).toHaveLength(2)

    expect((await as(member).patch(`/blood/donors/${offer.body.id}`, { status: 'active' })).status).toBe(403)
    expect((await visitor.patch(`/blood/donors/${offer.body.id}`, { status: 'active' })).status).toBe(401)
    const ok = await as(owner).patch(`/blood/donors/${offer.body.id}`, { status: 'active' })
    expect(ok.status).toBe(200)
    expect(await Activity.countDocuments({ communityId: gunaighor, action: 'blood.donor_approved', group: 'members' })).toBe(1)
    expect((await visitor.get('/blood/donors')).body).toHaveLength(1)
  })

  it('shows phones only to logged-in people and notes only to the committee', async () => {
    const add = await as(owner).post('/blood/donors', { name: 'রহিম', phone: '01722222222', bloodGroup: 'B+', village: 'উত্তর', note: 'রাতে ফোন নয়' })
    expect(add.status).toBe(201)
    expect(add.body).toMatchObject({ status: 'active', phone: '01722222222', note: 'রাতে ফোন নয়' })

    const pub = (await visitor.get('/blood/donors')).body[0]
    expect(pub).toMatchObject({ name: 'রহিম', bloodGroup: 'B+', village: 'উত্তর' })
    expect(pub.phone).toBeUndefined()
    expect(pub.note).toBeUndefined()
    const mem = (await as(member).get('/blood/donors')).body[0]
    expect(mem.phone).toBe('01722222222')
    expect(mem.note).toBeUndefined()

    // Another community sees nothing, and cannot use its token here.
    expect((await request(app).get('/api/v1/communities/rupganj/blood/donors')).body).toEqual([])
  })

  it('works out who can give now, and records "gave blood today"', async () => {
    const recent = await as(owner).post('/blood/donors', { name: 'ক', phone: '01722222221', bloodGroup: 'A+', lastDonated: daysAgo(30) })
    const old = await as(owner).post('/blood/donors', { name: 'খ', phone: '01722222222', bloodGroup: 'A+', lastDonated: daysAgo(120) })
    const off = await as(owner).post('/blood/donors', { name: 'গ', phone: '01722222223', bloodGroup: 'A+', available: false })
    expect(recent.body).toMatchObject({ canGive: false, nextDate: (() => { const d = new Date(`${daysAgo(30)}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 90); return d.toISOString().slice(0, 10) })() })
    expect(old.body.canGive).toBe(true)
    expect(off.body.canGive).toBe(false)

    expect((await as(treasurer).post(`/blood/donors/${old.body.id}/donated`)).status).toBe(403)
    const gave = await as(owner).post(`/blood/donors/${old.body.id}/donated`)
    expect(gave.body).toMatchObject({ lastDonated: todayBD(), canGive: false })
  })

  it('adds members with a known blood group once, and lets the committee edit and remove', async () => {
    await Member.create([
      { communityId: gunaighor, name: 'সদস্য ১', phone: '01744444441', bloodGroup: 'O-', joinedAt: '2025-01-01', status: 'active' },
      { communityId: gunaighor, name: 'সদস্য ২', phone: '01744444442', bloodGroup: '', joinedAt: '2025-01-01', status: 'active' },
      { communityId: gunaighor, name: 'সদস্য ৩', phone: '', bloodGroup: 'A+', joinedAt: '2025-01-01', status: 'active' },
      { communityId: gunaighor, name: 'সদস্য ৪', phone: '01744444444', bloodGroup: 'AB+', joinedAt: '2025-01-01', status: 'inactive' },
    ])
    expect((await as(member).post('/blood/donors/from-members')).status).toBe(403)
    expect((await as(owner).post('/blood/donors/from-members')).body).toEqual({ added: 1 })
    expect((await as(owner).post('/blood/donors/from-members')).body).toEqual({ added: 0 })

    const [d] = (await as(owner).get('/blood/donors')).body
    const edit = await as(owner).patch(`/blood/donors/${d.id}`, { village: 'দক্ষিণ', available: false })
    expect(edit.body).toMatchObject({ village: 'দক্ষিণ', available: false, canGive: false })
    expect((await as(owner).patch(`/blood/donors/${d.id}`, { communityId: new Types.ObjectId() })).status).toBe(400)

    expect((await as(member).del(`/blood/donors/${d.id}`)).status).toBe(403)
    expect((await as(owner).del(`/blood/donors/${d.id}`)).status).toBe(204)
    expect((await as(owner).get('/blood/donors')).body).toEqual([])
    expect((await as(owner).del(`/blood/donors/${d.id}`)).status).toBe(404)
  })
})
