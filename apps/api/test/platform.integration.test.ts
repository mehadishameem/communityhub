import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import mongoose from 'mongoose'
import { connectDb, disconnectDb } from '../src/db.js'
import { Community } from '../src/models/Community.js'
import { User } from '../src/models/User.js'
import { Membership } from '../src/models/Membership.js'
import { Session } from '../src/models/Session.js'
import { Activity, ActivityChain } from '../src/models/Activity.js'
import { Member } from '../src/models/Member.js'
import { Fund } from '../src/models/Money.js'
import { hashPassword } from '../src/lib/password.js'
import { testApp } from './helpers.js'

const uri = process.env.TEST_MONGODB_URI
const app = testApp({ loginLimit: 1000, createLimit: 1000 })
const PW = 'a-good-long-password-2026'

const newCommunity = (slug: string, login: string, extra: object = {}) => ({
  slug,
  name: { en: 'Rupganj Youth Society', bn: 'রূপগঞ্জ যুব সমাজ' },
  brand: '#1d4ed8',
  accent: '#f59e0b',
  monthlyDue: 20000,
  owner: { name: 'Karim', login, password: PW },
  ...extra,
})

describe.skipIf(!uri)('many communities: create, approve, list (real database)', () => {
  let platformToken: string

  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community, User, Membership, Session, Activity, ActivityChain, Member, Fund].map((m) => (m as typeof User).syncIndexes()))
    // The existing community and its owner, who also runs CommunityHub.
    const home = await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor', bn: 'গুনাইঘর' } })
    const boss = await User.create({ name: 'Shameem', phone: '01700000001', passwordHash: await hashPassword(PW), isPlatformAdmin: true })
    await Membership.create({ communityId: home._id, userId: boss._id, role: 'owner' })
    const res = await request(app).post('/api/v1/communities/gunaighor/auth/login').send({ phone: '01700000001', password: PW })
    platformToken = `Bearer ${res.body.accessToken as string}`
    expect(res.body.platformAdmin).toBe(true)
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })

  it('checks whether a web address is free', async () => {
    expect((await request(app).get('/api/v1/communities-check/rupganj')).body).toMatchObject({ available: true })
    expect((await request(app).get('/api/v1/communities-check/gunaighor')).body).toMatchObject({ available: false })
    expect((await request(app).get('/api/v1/communities-check/admin')).body).toMatchObject({ available: false })
    expect((await request(app).get('/api/v1/communities-check/A b')).body).toMatchObject({ available: false })
  })

  it('creates a pending community, makes the creator its owner and logs them in', async () => {
    const res = await request(app).post('/api/v1/communities').send(newCommunity('rupganj', '01811111111'))
    expect(res.status).toBe(201)
    expect(res.body.community).toEqual({ slug: 'rupganj', status: 'pending' })
    expect(res.body.session).toMatchObject({ role: 'owner', name: 'Karim', community: 'rupganj' })
    expect(res.headers['set-cookie']?.[0]).toMatch(/^ch_rt=/)
    const c = await Community.findOne({ slug: 'rupganj' }).lean()
    expect(c?.monthlyDue).toBe(20000)
    expect(await Fund.exists({ communityId: c!._id, key: 'general' })).toBeTruthy()
    expect(await Activity.exists({ communityId: c!._id, action: 'community.created' })).toBeTruthy()

    // The owner can already set it up while it waits.
    const token = `Bearer ${res.body.session.accessToken as string}`
    const set = await request(app).patch('/api/v1/communities/rupganj/settings').set('Authorization', token).send({ tagline: { en: 'Together', bn: 'একসাথে' } })
    expect(set.status).toBe(200)
    expect(set.body.status).toBe('pending')

    // Visitors see it as pending; it isn't in the public list yet.
    expect((await request(app).get('/api/v1/communities/rupganj/public')).body.status).toBe('pending')
    const list = await request(app).get('/api/v1/communities')
    expect(list.body.map((x: { slug: string }) => x.slug)).toEqual(['gunaighor'])
  })

  it('refuses a taken or reserved address, a weak password, and someone else\'s account', async () => {
    expect((await request(app).post('/api/v1/communities').send(newCommunity('rupganj', '01822222222'))).status).toBe(409)
    expect((await request(app).post('/api/v1/communities').send(newCommunity('api', '01822222222'))).status).toBe(400)
    expect((await request(app).post('/api/v1/communities').send({ ...newCommunity('weakpw', '01822222222'), owner: { name: 'X Y', login: '01822222222', password: '123' } })).status).toBe(400)
    // The phone already has an account (Karim's): the wrong password is refused, nothing is created.
    const stolen = await request(app).post('/api/v1/communities').send({ ...newCommunity('narsingdi', '01811111111'), owner: { name: 'Bad', login: '01811111111', password: 'not-karims-password-1' } })
    expect(stolen.status).toBe(409)
    expect(await Community.exists({ slug: 'narsingdi' })).toBeNull()
  })

  it('lets an existing account own a second community with its own password', async () => {
    const res = await request(app).post('/api/v1/communities').send(newCommunity('narsingdi', '01811111111'))
    expect(res.status).toBe(201)
    expect(await User.countDocuments({ phone: '01811111111' })).toBe(1)
  })

  it('only CommunityHub administrators review communities', async () => {
    const karim = await request(app).post('/api/v1/communities/rupganj/auth/login').send({ phone: '01811111111', password: PW })
    const token = `Bearer ${karim.body.accessToken as string}`
    expect((await request(app).get('/api/v1/platform/communities').set('Authorization', token)).status).toBe(403)
    expect((await request(app).get('/api/v1/platform/communities')).status).toBe(401)

    const pending = await request(app).get('/api/v1/platform/communities?status=pending').set('Authorization', platformToken)
    expect(pending.status).toBe(200)
    expect(pending.body.map((x: { slug: string }) => x.slug).sort()).toEqual(['narsingdi', 'rupganj'])
    expect(pending.body[0].owners[0]).toMatchObject({ name: 'Karim', phone: '01811111111' })
  })

  it('approves and rejects, with the decision in the community\'s activity log', async () => {
    const rupganj = await Community.findOne({ slug: 'rupganj' }).lean()
    const ok = await request(app).patch(`/api/v1/platform/communities/${rupganj!._id}`).set('Authorization', platformToken).send({ status: 'active' })
    expect(ok.status).toBe(200)
    expect(await Activity.exists({ communityId: rupganj!._id, action: 'community.approved' })).toBeTruthy()
    expect((await request(app).get('/api/v1/communities/rupganj/public')).body.status).toBe('active')
    expect((await request(app).get('/api/v1/communities')).body.map((x: { slug: string }) => x.slug)).toEqual(['gunaighor', 'rupganj'])

    const narsingdi = await Community.findOne({ slug: 'narsingdi' }).lean()
    await request(app).patch(`/api/v1/platform/communities/${narsingdi!._id}`).set('Authorization', platformToken).send({ status: 'rejected', note: 'Duplicate' }).expect(200)
    expect((await request(app).get('/api/v1/communities/narsingdi/public')).status).toBe(404)
  })

  it('maps a custom web address to its community', async () => {
    const rupganj = await Community.findOne({ slug: 'rupganj' }).lean()
    await request(app).patch(`/api/v1/platform/communities/${rupganj!._id}`).set('Authorization', platformToken).send({ domains: ['rupganj.org'] }).expect(200)
    expect((await request(app).get('/api/v1/domains/www.rupganj.org')).body).toEqual({ slug: 'rupganj' })
    expect((await request(app).get('/api/v1/domains/unknown.org')).status).toBe(404)
    const home = await Community.findOne({ slug: 'gunaighor' }).lean()
    expect((await request(app).patch(`/api/v1/platform/communities/${home!._id}`).set('Authorization', platformToken).send({ domains: ['rupganj.org'] })).status).toBe(409)
  })

  it('hides a community from the public list when its owner unlists it', async () => {
    const karim = await request(app).post('/api/v1/communities/rupganj/auth/login').send({ phone: '01811111111', password: PW })
    await request(app).patch('/api/v1/communities/rupganj/settings').set('Authorization', `Bearer ${karim.body.accessToken as string}`).send({ listed: false }).expect(200)
    expect((await request(app).get('/api/v1/communities')).body.map((x: { slug: string }) => x.slug)).toEqual(['gunaighor'])
  })
})
