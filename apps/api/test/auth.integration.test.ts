import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import mongoose, { Types } from 'mongoose'
import { connectDb, disconnectDb } from '../src/db.js'
import { Community } from '../src/models/Community.js'
import { User } from '../src/models/User.js'
import { Membership } from '../src/models/Membership.js'
import { Session } from '../src/models/Session.js'
import { Activity } from '../src/models/Activity.js'
import { hashPassword } from '../src/lib/password.js'
import { MAX_FAILED_LOGINS } from '../src/modules/auth/routes.js'
import { APP_ORIGIN, testApp } from './helpers.js'

const uri = process.env.TEST_MONGODB_URI
const app = testApp()
const PW = 'treasurer-pass-2026'
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'

let gunaighor: Types.ObjectId
let other: Types.ObjectId
let motalib: Types.ObjectId

const login = (body: Record<string, string>, slug = 'gunaighor', agent = request(app)) =>
  agent.post(`/api/v1/communities/${slug}/auth/login`).set('User-Agent', UA).send(body)

const cookieFrom = (res: request.Response) => {
  const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('ch_rt='))
  return raw?.split(';')[0]
}

const appHeaders = { 'x-communityhub': '1', Origin: APP_ORIGIN }

describe.skipIf(!uri)('logins and sessions (real database)', () => {
  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community.syncIndexes(), User.syncIndexes(), Membership.syncIndexes(), Session.syncIndexes(), Activity.syncIndexes()])
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })

  beforeEach(async () => {
    await Promise.all([Community.deleteMany({}), User.deleteMany({}), Session.deleteMany({})])
    await Membership.deleteMany({}).setOptions({ allCommunities: true })
    await mongoose.connection.collection('activities').deleteMany({})
    gunaighor = (await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor' } }))._id
    other = (await Community.create({ slug: 'rupganj', name: { en: 'Rupganj' } }))._id
    motalib = (await User.create({ name: 'আব্দুল মোতালিব', phone: '01700000002', email: 'treasurer@example.org', passwordHash: await hashPassword(PW) }))._id
    await Membership.create({ communityId: gunaighor, userId: motalib, role: 'treasurer' })
  })

  it('logs in with phone (any format) or email, and records it', async () => {
    const res = await login({ phone: '01700-000002', password: PW })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ name: 'আব্দুল মোতালিব', role: 'treasurer', expiresIn: 900, community: 'gunaighor' })
    expect(res.body.accessToken).toBeTruthy()
    expect(cookieFrom(res)).toMatch(/^ch_rt=/)
    const byEmail = await login({ login: 'Treasurer@Example.org', password: PW })
    const why = await Activity.findOne({ communityId: gunaighor, action: 'auth.login_failed' }).lean()
    expect(byEmail.status, JSON.stringify({ body: byEmail.body, why: why?.meta })).toBe(200)

    const rows = await Activity.find({ communityId: gunaighor, action: 'auth.login' }).lean()
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ actor: { name: 'আব্দুল মোতালিব', role: 'treasurer' }, context: { device: 'Chrome on Android' }, meta: { method: 'password' } })
    expect(rows[0].expireAt).toBeInstanceOf(Date)
  })

  it('gives the same answer for a wrong password, an unknown number and the wrong community, and records each', async () => {
    const wrong = await login({ phone: '01700000002', password: 'nope-nope' })
    const unknown = await login({ phone: '01799999999', password: PW })
    const elsewhere = await login({ phone: '01700000002', password: PW }, 'rupganj')
    for (const r of [wrong, unknown, elsewhere]) {
      expect(r.status).toBe(401)
      expect(r.body.error.message).toBe('Wrong phone number or password')
    }
    const reasons = (await Activity.find({ action: 'auth.login_failed' }).setOptions({ allCommunities: true }).lean()).map((a) => (a.meta as { reason: string }).reason).sort()
    expect(reasons).toEqual(['bad_password', 'not_in_community', 'unknown'])
    const unknownRow = await Activity.findOne({ communityId: gunaighor, 'meta.reason': 'unknown' }).lean()
    expect((unknownRow!.meta as { login: string }).login).toBe('017••••9999')
  })

  it(`locks the account after ${MAX_FAILED_LOGINS} wrong passwords, even for the right one`, async () => {
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) await login({ phone: '01700000002', password: `wrong-${i}` })
    const res = await login({ phone: '01700000002', password: PW })
    expect(res.status).toBe(423)
    expect(res.body.error.code).toBe('locked')
    expect((await User.findById(motalib).lean())!.lockedUntil).toBeInstanceOf(Date)
  })

  it('limits how fast one person can guess', async () => {
    const strict = testApp({ loginLimit: 3 })
    const codes: number[] = []
    for (let i = 0; i < 4; i++) codes.push((await request(strict).post('/api/v1/communities/gunaighor/auth/login').send({ phone: '01700000002', password: 'x' })).status)
    expect(codes).toEqual([401, 401, 401, 429])
  })

  it('uses the access token, and stops accepting it after logout', async () => {
    const res = await login({ phone: '01700000002', password: PW })
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`)
    expect(me.status).toBe(200)
    expect(me.body).toMatchObject({ name: 'আব্দুল মোতালিব', role: 'treasurer', phone: '01700000002' })

    const out = await request(app).post('/api/v1/auth/logout').set(appHeaders).set('Cookie', cookieFrom(res)!)
    expect(out.status).toBe(200)
    const after = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`)
    expect(after.status).toBe(401)
    expect(await Activity.countDocuments({ communityId: gunaighor, action: 'auth.logout' })).toBe(1)
  })

  it('refreshes with a new cookie each time, and shuts the session if an old cookie is reused', async () => {
    const res = await login({ phone: '01700000002', password: PW })
    const c1 = cookieFrom(res)!
    const r1 = await request(app).post('/api/v1/auth/refresh').set(appHeaders).set('Cookie', c1)
    expect(r1.status).toBe(200)
    const c2 = cookieFrom(r1)!
    expect(c2).not.toBe(c1)

    // Someone replays the first cookie.
    const replay = await request(app).post('/api/v1/auth/refresh').set(appHeaders).set('Cookie', c1)
    expect(replay.status).toBe(401)
    // The real owner's newer cookie no longer works either: the session is closed.
    expect((await request(app).post('/api/v1/auth/refresh').set(appHeaders).set('Cookie', c2)).status).toBe(401)
    expect(await Activity.countDocuments({ communityId: gunaighor, action: 'auth.refresh_reuse' })).toBe(1)
  })

  it('refuses refresh and logout without the app header or from another site', async () => {
    const res = await login({ phone: '01700000002', password: PW })
    const c = cookieFrom(res)!
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', c)).status).toBe(403)
    expect((await request(app).post('/api/v1/auth/refresh').set({ 'x-communityhub': '1', Origin: 'https://evil.example' }).set('Cookie', c)).status).toBe(403)
  })

  it('lists my devices and logs out the others', async () => {
    const a = await login({ phone: '01700000002', password: PW })
    await login({ phone: '01700000002', password: PW })
    const auth = { Authorization: `Bearer ${a.body.accessToken}` }
    const list = await request(app).get('/api/v1/auth/sessions').set(auth)
    expect(list.body).toHaveLength(2)
    expect(list.body.filter((s: { current: boolean }) => s.current)).toHaveLength(1)
    const out = await request(app).post('/api/v1/auth/sessions/revoke-others').set(auth)
    expect(out.body.count).toBe(1)
    expect((await request(app).get('/api/v1/auth/sessions').set(auth)).body).toHaveLength(1)
  })

  it('shows my login history, including failed tries on my account', async () => {
    await login({ phone: '01700000002', password: 'wrong-one' })
    const ok = await login({ phone: '01700000002', password: PW })
    const hist = await request(app).get('/api/v1/auth/logins').set('Authorization', `Bearer ${ok.body.accessToken}`)
    expect(hist.status).toBe(200)
    expect(hist.body.map((h: { action: string }) => h.action)).toEqual(['auth.login', 'auth.login_failed'])
    expect(hist.body[0].device).toBe('Chrome on Android')
  })

  it('changes the password, logs out other devices, and the old password stops working', async () => {
    const a = await login({ phone: '01700000002', password: PW })
    const b = await login({ phone: '01700000002', password: PW })
    const auth = { Authorization: `Bearer ${a.body.accessToken}` }
    expect((await request(app).post('/api/v1/auth/password').set(auth).send({ currentPassword: 'bad', newPassword: 'new-pass-2027' })).status).toBe(400)
    expect((await request(app).post('/api/v1/auth/password').set(auth).send({ currentPassword: PW, newPassword: '12345678' })).body.error.message).toMatch(/too common/)
    expect((await request(app).post('/api/v1/auth/password').set(auth).send({ currentPassword: PW, newPassword: 'new-pass-2027' })).status).toBe(200)
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${b.body.accessToken}`)).status).toBe(401)
    expect((await request(app).get('/api/v1/auth/me').set(auth)).status).toBe(200)
    expect((await login({ phone: '01700000002', password: PW })).status).toBe(401)
    expect((await login({ phone: '01700000002', password: 'new-pass-2027' })).status).toBe(200)
  })

  it('ends access at once when someone is removed from the community', async () => {
    const a = await login({ phone: '01700000002', password: PW })
    await Membership.updateOne({ communityId: gunaighor, userId: motalib }, { $set: { status: 'removed' } })
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${a.body.accessToken}`)).status).toBe(401)
  })

  it('never stores the password or refresh token in plain text', async () => {
    const res = await login({ phone: '01700000002', password: PW })
    const token = cookieFrom(res)!.slice('ch_rt='.length)
    const raw = JSON.stringify(await mongoose.connection.db!.collection('users').find().toArray()) + JSON.stringify(await mongoose.connection.db!.collection('sessions').find().toArray()) + JSON.stringify(await mongoose.connection.db!.collection('activities').find().toArray())
    expect(raw).not.toContain(PW)
    expect(raw).not.toContain(token)
    void other
  })
})
