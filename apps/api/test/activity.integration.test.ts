import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import mongoose, { Types } from 'mongoose'
import type { Request } from 'express'
import { connectDb, disconnectDb } from '../src/db.js'
import { Community } from '../src/models/Community.js'
import { User } from '../src/models/User.js'
import { Membership } from '../src/models/Membership.js'
import { Session } from '../src/models/Session.js'
import { Activity, ActivityChain, ActivityImmutable } from '../src/models/Activity.js'
import { hashPassword } from '../src/lib/password.js'
import { recordActivity, verifyChain, withActivity } from '../src/modules/activity/record.js'
import { testApp } from './helpers.js'
import type { Role } from '../src/lib/permissions.js'

const uri = process.env.TEST_MONGODB_URI
const app = testApp()
const PW = 'a-good-password-2026'
// A stand-in for an Express request when writing records directly.
const fakeReq = { ip: '103.0.0.1', id: 'req-1', get: () => 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36' } as unknown as Request

let cid: Types.ObjectId
const people: Record<string, { id: Types.ObjectId; token?: string }> = {}

async function person(name: string, phone: string, role: Role) {
  const u = await User.create({ name, phone, passwordHash: await hashPassword(PW) })
  await Membership.create({ communityId: cid, userId: u._id, role })
  const res = await request(app).post('/api/v1/communities/gunaighor/auth/login').send({ phone, password: PW })
  people[role] = { id: u._id, token: res.body.accessToken }
}
const as = (role: string) => ({ Authorization: `Bearer ${people[role].token}` })

describe.skipIf(!uri)('activity log (real database)', () => {
  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community, User, Membership, Session, Activity, ActivityChain].map((m) => (m as typeof Community).syncIndexes()))
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })
  beforeEach(async () => {
    const db = mongoose.connection.db!
    for (const c of ['communities', 'users', 'memberships', 'sessions', 'activities', 'activitychains']) await db.collection(c).deleteMany({})
    cid = (await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor', bn: 'গুনাইঘর' } }))._id
    await person('মেহেদী হাসান শামীম', '01700000001', 'owner')
    await person('আব্দুল মোতালিব', '01700000002', 'treasurer')
    await person('ফারহানা ইয়াসমিন', '01700000006', 'member')
  })

  const write = (action: string, extra: Partial<Parameters<typeof recordActivity>[1]> = {}) =>
    recordActivity(fakeReq, { communityId: cid, action, actor: { userId: people.treasurer.id, name: 'আব্দুল মোতালিব', role: 'treasurer' }, ...extra })

  it('records who, what, before → after, reason, device and time, and chains the records', async () => {
    const expenseId = new Types.ObjectId()
    await write('expense.create', { entity: { type: 'expense', id: expenseId, label: 'কম্বল' }, after: { title: 'কম্বল', amount: 7000000, fund: 'general' } })
    await write('expense.update', { entity: { type: 'expense', id: expenseId, label: 'কম্বল' }, before: { title: 'কম্বল', amount: 7000000, fund: 'general' }, after: { title: 'কম্বল', amount: 7500000, fund: 'relief' }, reason: 'Receipt showed more' })
    const rows = await Activity.find({ communityId: cid, group: 'money' }).sort({ seq: 1 }).lean()
    expect(rows.map((r) => r.seq)).toEqual([1, 2])
    expect(rows[1]).toMatchObject({
      action: 'expense.update',
      actor: { name: 'আব্দুল মোতালিব', role: 'treasurer' },
      changes: [{ field: 'amount', before: 7000000, after: 7500000 }, { field: 'fund', before: 'general', after: 'relief' }],
      reason: 'Receipt showed more',
      context: { device: 'Chrome on Windows', ip: '103.0.0.1' },
      prevHash: rows[0].hash,
    })
    expect(await verifyChain(cid)).toEqual({ ok: true, checked: 2, lastSeq: 2 })
  })

  it('keeps login records outside the chain (they expire)', async () => {
    const logins = await Activity.find({ communityId: cid, action: 'auth.login' }).lean()
    expect(logins.length).toBe(3)
    expect(logins.every((l) => l.seq === undefined && l.expireAt instanceof Date)).toBe(true)
  })

  it('refuses any edit or delete from the app', async () => {
    await write('expense.create')
    await expect(Activity.updateOne({ communityId: cid }, { $set: { reason: 'x' } })).rejects.toBeInstanceOf(ActivityImmutable)
    await expect(Activity.deleteMany({ communityId: cid })).rejects.toBeInstanceOf(ActivityImmutable)
    const doc = await Activity.findOne({ communityId: cid, action: 'expense.create' })
    doc!.reason = 'changed'
    await expect(doc!.save()).rejects.toBeInstanceOf(ActivityImmutable)
  })

  it('notices a record changed directly in the database', async () => {
    await write('expense.create', { after: { amount: 100 } })
    await write('expense.update', { before: { amount: 100 }, after: { amount: 200 } })
    await write('expense.update', { before: { amount: 200 }, after: { amount: 300 } })
    await mongoose.connection.db!.collection('activities').updateOne({ communityId: cid, seq: 2 }, { $set: { 'changes.0.after': 150 } })
    const r = await verifyChain(cid)
    expect(r).toMatchObject({ ok: false, problem: { seq: 2, kind: 'changed' } })
  })

  it('notices a record deleted from the middle or the end', async () => {
    for (let i = 0; i < 3; i++) await write('expense.create', { after: { n: i } })
    await mongoose.connection.db!.collection('activities').deleteOne({ communityId: cid, seq: 2 })
    expect(await verifyChain(cid)).toMatchObject({ ok: false, problem: { seq: 2, kind: 'missing' } })
    await mongoose.connection.db!.collection('activities').deleteMany({ communityId: cid, seq: { $gte: 2 } })
    expect(await verifyChain(cid)).toMatchObject({ ok: false, problem: { kind: 'head_mismatch' } })
  })

  it('keeps the chain correct when many changes happen at the same moment', async () => {
    await Promise.all(Array.from({ length: 15 }, (_, i) => write('expense.create', { after: { n: i } })))
    const r = await verifyChain(cid)
    expect(r).toEqual({ ok: true, checked: 15, lastSeq: 15 })
  })

  it('saves a change and its record together, or neither', async () => {
    // Succeeds: both saved.
    await withActivity(fakeReq, async (session) => {
      await Community.updateOne({ _id: cid }, { $set: { logoText: 'GCF' } }, { session })
      return { result: null, activity: { communityId: cid, action: 'settings.update', before: { logoText: '' }, after: { logoText: 'GCF' } } }
    })
    expect((await Community.findById(cid).lean())!.logoText).toBe('GCF')
    expect(await Activity.countDocuments({ communityId: cid, action: 'settings.update' })).toBe(1)

    // Fails after the change: the change is rolled back and nothing is recorded.
    await expect(
      withActivity(fakeReq, async (session) => {
        await Community.updateOne({ _id: cid }, { $set: { logoText: 'XXX' } }, { session })
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect((await Community.findById(cid).lean())!.logoText).toBe('GCF')
    expect(await Activity.countDocuments({ communityId: cid, action: 'settings.update' })).toBe(1)
  })

  it('lets the owner filter, search and open records, with full before and after', async () => {
    await write('expense.update', { entity: { type: 'expense', id: new Types.ObjectId(), label: 'কম্বল' }, before: { amount: 1 }, after: { amount: 2 }, reason: 'ভুল সংশোধন' })
    await write('member.accept', { entity: { type: 'member', id: new Types.ObjectId(), label: 'জসিম উদ্দিন' } })

    const money = await request(app).get('/api/v1/communities/gunaighor/activity?group=money').set(as('owner'))
    expect(money.status).toBe(200)
    expect(money.body.items.map((i: { action: string }) => i.action)).toEqual(['expense.update'])

    const search = await request(app).get('/api/v1/communities/gunaighor/activity').query({ q: 'জসিম' }).set(as('owner'))
    expect(search.body.items).toHaveLength(1)

    const logins = await request(app).get('/api/v1/communities/gunaighor/activity?group=logins').set(as('owner'))
    expect(logins.body.total).toBe(3)

    const one = await request(app).get(`/api/v1/communities/gunaighor/activity/${money.body.items[0].id}`).set(as('owner'))
    expect(one.body).toMatchObject({ before: { amount: 1 }, after: { amount: 2 }, reason: 'ভুল সংশোধন' })
  })

  it('shows one item’s whole history', async () => {
    const id = new Types.ObjectId()
    await write('expense.create', { entity: { type: 'expense', id }, after: { amount: 1 } })
    await write('expense.update', { entity: { type: 'expense', id }, before: { amount: 1 }, after: { amount: 2 } })
    await write('expense.create', { entity: { type: 'expense', id: new Types.ObjectId() } })
    const res = await request(app).get(`/api/v1/communities/gunaighor/activity/entity/expense/${id}`).set(as('treasurer'))
    expect(res.body.items.map((i: { action: string }) => i.action)).toEqual(['expense.update', 'expense.create'])
  })

  it('shows treasurers money records only, and members nothing', async () => {
    await write('expense.create')
    await write('team.role_changed')
    const t = await request(app).get('/api/v1/communities/gunaighor/activity').set(as('treasurer'))
    expect(t.body.items.every((i: { group: string }) => i.group === 'money')).toBe(true)
    expect((await request(app).get('/api/v1/communities/gunaighor/activity?group=team').set(as('treasurer'))).status).toBe(403)
    expect((await request(app).get('/api/v1/communities/gunaighor/activity/integrity').set(as('treasurer'))).status).toBe(403)
    expect((await request(app).get('/api/v1/communities/gunaighor/activity').set(as('member'))).status).toBe(403)
    expect((await request(app).get('/api/v1/communities/gunaighor/activity')).status).toBe(401)
  })

  it('keeps communities apart', async () => {
    const other = await Community.create({ slug: 'rupganj', name: { en: 'Rupganj' } })
    await recordActivity(fakeReq, { communityId: other._id, action: 'expense.create', entity: { type: 'expense', label: 'secret' } })
    const res = await request(app).get('/api/v1/communities/gunaighor/activity').query({ q: 'secret' }).set(as('owner'))
    expect(res.body.total).toBe(0)
    // A Gunaighor login can't be used on Rupganj's addresses.
    expect((await request(app).get('/api/v1/communities/rupganj/activity').set(as('owner'))).status).toBe(403)
  })

  it('downloads a CSV that Excel reads in Bangla, and records the download', async () => {
    await write('expense.update', { entity: { type: 'expense', label: 'কম্বল' }, before: { amount: 1 }, after: { amount: 2 } })
    const res = await request(app).get('/api/v1/communities/gunaighor/activity/export.csv?group=money').set(as('owner'))
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/csv')
    expect(res.text.charCodeAt(0)).toBe(0xfeff)
    expect(res.text).toContain('কম্বল')
    expect(res.text).toContain('amount: 1 → 2')
    expect(await Activity.countDocuments({ communityId: cid, action: 'data.activity_exported' })).toBe(1)
  })

  it('reports the log as intact through the API', async () => {
    await write('expense.create')
    const res = await request(app).get('/api/v1/communities/gunaighor/activity/integrity').set(as('owner'))
    expect(res.body).toEqual({ ok: true, checked: 1, lastSeq: 1 })
  })

  it('lets only the creator clear the whole history, and starts a fresh chain', async () => {
    await write('expense.create')
    await write('expense.create')
    const G = '/api/v1/communities/gunaighor/activity'
    expect((await request(app).post(`${G}/clear`).set(as('treasurer')).send({ confirm: true })).status).toBe(403)
    expect((await request(app).post(`${G}/clear`).set(as('owner')).send({})).status).toBe(400)
    const res = await request(app).post(`${G}/clear`).set(as('owner')).send({ confirm: true })
    expect(res.status).toBe(200)
    expect(res.body.removed).toBeGreaterThanOrEqual(2)
    const left = await Activity.find({ communityId: cid }).lean()
    expect(left).toHaveLength(1)
    expect(left[0]).toMatchObject({ action: 'data.activity_cleared', seq: 1 })
    expect((await request(app).get(`${G}/integrity`).set(as('owner'))).body).toEqual({ ok: true, checked: 1, lastSeq: 1 })
    await write('expense.create')
    expect((await request(app).get(`${G}/integrity`).set(as('owner'))).body).toEqual({ ok: true, checked: 2, lastSeq: 2 })
  })
})
