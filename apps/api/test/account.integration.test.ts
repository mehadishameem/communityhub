import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import mongoose from 'mongoose'
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose'
import { connectDb, disconnectDb } from '../src/db.js'
import { createApp } from '../src/app.js'
import { Community } from '../src/models/Community.js'
import { User } from '../src/models/User.js'
import { Membership } from '../src/models/Membership.js'
import { Session } from '../src/models/Session.js'
import { Activity, ActivityChain } from '../src/models/Activity.js'
import { ResetCode } from '../src/models/ResetCode.js'
import { hashPassword } from '../src/lib/password.js'
import { useGoogleKeys } from '../src/lib/google.js'
import { useMailSender, type Mail } from '../src/lib/mail.js'
import { APP_ORIGIN, TEST_SECRET } from './helpers.js'

const uri = process.env.TEST_MONGODB_URI
const CLIENT_ID = 'test-client.apps.googleusercontent.com'
const PW = 'a-good-long-password-2026'
const app = createApp(
  { APP_URL: [APP_ORIGIN], LOG_LEVEL: 'silent', NODE_ENV: 'test', JWT_SECRET: TEST_SECRET, AUDIT_HASH_SECRET: 'audit-secret-for-tests-long-enough-1234', GOOGLE_CLIENT_ID: CLIENT_ID },
  { loginLimit: 1000, resetLimit: 1000 },
)
const G = '/api/v1/communities/gunaighor'

describe.skipIf(!uri)('Google sign-in and email reset codes (real database)', () => {
  const sent: Mail[] = []
  let sign: (claims: Record<string, unknown>, aud?: string) => Promise<string>

  beforeAll(async () => {
    await connectDb(uri!)
    await mongoose.connection.dropDatabase()
    await Promise.all([Community, User, Membership, Session, Activity, ActivityChain, ResetCode].map((m) => (m as typeof User).syncIndexes()))
    const home = await Community.create({ slug: 'gunaighor', name: { en: 'Gunaighor', bn: 'গুনাইঘর' } })
    const rina = await User.create({ name: 'Rina', phone: '01711111111', email: 'rina@example.com', passwordHash: await hashPassword(PW) })
    await Membership.create({ communityId: home._id, userId: rina._id, role: 'treasurer' })
    await User.create({ name: 'Outsider', phone: '01722222222', email: 'out@example.com', passwordHash: await hashPassword(PW) })

    // A stand-in for Google's signing keys.
    const { privateKey, publicKey } = await generateKeyPair('RS256')
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }
    useGoogleKeys(createLocalJWKSet({ keys: [jwk] }))
    sign = (claims, aud = CLIENT_ID) =>
      new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer('https://accounts.google.com').setAudience(aud).setIssuedAt().setExpirationTime('5m').sign(privateKey)
    useMailSender(async (m) => {
      sent.push(m)
    })
  })
  afterAll(async () => {
    useMailSender(null)
    await mongoose.connection.dropDatabase()
    await disconnectDb()
  })

  it('tells the website what is switched on', async () => {
    expect((await request(app).get('/api/v1/config')).body).toEqual({ googleClientId: CLIENT_ID, emailReset: true })
  })

  it('signs in with Google when the verified email belongs to a team member', async () => {
    const credential = await sign({ sub: 'g-123', email: 'Rina@example.com', email_verified: true, name: 'Rina' })
    const res = await request(app).post(`${G}/auth/google`).send({ credential })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ name: 'Rina', role: 'treasurer', community: 'gunaighor' })
    expect((await User.findOne({ phone: '01711111111' }).lean())?.googleId).toBe('g-123')
  })

  it('refuses unverified emails, other apps\' tokens, and people outside the community', async () => {
    const unverified = await sign({ sub: 'g-9', email: 'rina@example.com', email_verified: false })
    expect((await request(app).post(`${G}/auth/google`).send({ credential: unverified })).status).toBe(401)
    const otherApp = await sign({ sub: 'g-123', email: 'rina@example.com', email_verified: true }, 'someone-else')
    expect((await request(app).post(`${G}/auth/google`).send({ credential: otherApp })).status).toBe(401)
    const outsider = await sign({ sub: 'g-5', email: 'out@example.com', email_verified: true })
    expect((await request(app).post(`${G}/auth/google`).send({ credential: outsider })).status).toBe(401)
  })

  it('emails a reset code only to team members, but answers the same either way', async () => {
    expect((await request(app).post(`${G}/auth/forgot`).send({ email: 'nobody@example.com' })).body).toEqual({ ok: true })
    expect((await request(app).post(`${G}/auth/forgot`).send({ email: 'out@example.com' })).body).toEqual({ ok: true })
    expect(sent).toHaveLength(0)
    expect((await request(app).post(`${G}/auth/forgot`).send({ email: 'rina@example.com' })).body).toEqual({ ok: true })
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe('rina@example.com')
    expect(sent[0].text).toMatch(/\b\d{6}\b/)
  })

  it('resets the password with the right code, logs out other devices, and stops guessing', async () => {
    const code = sent[0].text.match(/\b(\d{6})\b/)![1]
    const wrong = code === '000000' ? '111111' : '000000'
    expect((await request(app).post(`${G}/auth/reset`).send({ email: 'rina@example.com', code: wrong, password: 'new-password-2026-ok' })).status).toBe(400)
    const ok = await request(app).post(`${G}/auth/reset`).send({ email: 'rina@example.com', code, password: 'new-password-2026-ok' })
    expect(ok.status).toBe(200)
    expect(ok.body.role).toBe('treasurer')
    // The code works once.
    expect((await request(app).post(`${G}/auth/reset`).send({ email: 'rina@example.com', code, password: 'another-password-2026' })).status).toBe(400)
    const login = await request(app).post(`${G}/auth/login`).send({ phone: '01711111111', password: 'new-password-2026-ok' })
    expect(login.status).toBe(200)
    // The Google session from before was closed.
    expect(await Session.countDocuments({ revokeReason: 'password_changed' })).toBeGreaterThan(0)

    // Five wrong tries use up a code.
    await request(app).post(`${G}/auth/forgot`).send({ email: 'rina@example.com' })
    const next = sent.at(-1)!.text.match(/\b(\d{6})\b/)![1]
    const bad = next === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) await request(app).post(`${G}/auth/reset`).send({ email: 'rina@example.com', code: bad, password: 'x-password-2026-long' })
    expect((await request(app).post(`${G}/auth/reset`).send({ email: 'rina@example.com', code: next, password: 'x-password-2026-long' })).status).toBe(400)
  })

  it('lets people add their email, then use it for Google sign-in', async () => {
    const home = await Community.findOne({ slug: 'gunaighor' }).lean()
    const kamal = await User.create({ name: 'Kamal', phone: '01733333333', passwordHash: await hashPassword(PW) })
    await Membership.create({ communityId: home!._id, userId: kamal._id, role: 'member' })
    const login = await request(app).post(`${G}/auth/login`).send({ phone: '01733333333', password: PW })
    const token = `Bearer ${login.body.accessToken as string}`
    expect((await request(app).patch('/api/v1/auth/me').set('Authorization', token).send({ email: 'rina@example.com' })).status).toBe(409)
    const ok = await request(app).patch('/api/v1/auth/me').set('Authorization', token).send({ email: 'Kamal@Example.com' })
    expect(ok.body.email).toBe('kamal@example.com')
    const credential = await sign({ sub: 'g-kamal', email: 'kamal@example.com', email_verified: true })
    expect((await request(app).post(`${G}/auth/google`).send({ credential })).body.name).toBe('Kamal')
  })
})
