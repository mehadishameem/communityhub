import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword, weakPassword } from '../src/lib/password.js'
import { describeDevice, maskLogin, normalisePhone, parseLogin } from '../src/lib/identity.js'
import { signAccessToken, verifyAccessToken, sha256, randomToken } from '../src/lib/tokens.js'
import { refreshCookieOptions } from '../src/modules/auth/cookies.js'
import { can } from '../src/lib/permissions.js'
import { TEST_SECRET } from './helpers.js'

describe('passwords', () => {
  it('hashes with a fresh salt and verifies only the right password', async () => {
    const a = await hashPassword('গোপন-password-1')
    const b = await hashPassword('গোপন-password-1')
    expect(a).not.toBe(b)
    expect(a.startsWith('scrypt$32768$8$1$')).toBe(true)
    expect(await verifyPassword('গোপন-password-1', a)).toBe(true)
    expect(await verifyPassword('গোপন-password-2', a)).toBe(false)
    expect(await verifyPassword('x', 'garbage')).toBe(false)
  })

  it('rejects short and very common passwords', () => {
    expect(weakPassword('short')).toMatch(/8 characters/)
    expect(weakPassword('12345678')).toMatch(/too common/)
    expect(weakPassword('ঝড়-বৃষ্টি-2026')).toBeNull()
  })
})

describe('phone numbers and emails', () => {
  it('normalises Bangladeshi mobile numbers', () => {
    expect(normalisePhone('01700-000001')).toBe('01700000001')
    expect(normalisePhone('+880 1700 000001')).toBe('01700000001')
    expect(normalisePhone('০১৭০০-০০০০০১')).toBe('01700000001')
    expect(normalisePhone('8801700000001')).toBe('01700000001')
    expect(normalisePhone('01200000001')).toBeNull()
    expect(normalisePhone('0170000000')).toBeNull()
  })

  it('reads a login as phone or email, and masks it for the log', () => {
    expect(parseLogin(' Owner@Example.org ')).toEqual({ email: 'owner@example.org' })
    expect(parseLogin('01700-000001')).toEqual({ phone: '01700000001' })
    expect(parseLogin('hello')).toBeNull()
    expect(maskLogin('01700000001')).toBe('017••••0001')
    expect(maskLogin('shameem@gmail.com')).toBe('s•••@gmail.com')
  })

  it('describes devices in plain words', () => {
    expect(describeDevice('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toBe('Chrome on Android')
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Edge on Windows')
    expect(describeDevice(undefined)).toBe('Unknown device')
  })
})

describe('tokens', () => {
  it('signs and checks access tokens, refusing tampered or foreign ones', async () => {
    const t = await signAccessToken({ sub: 'u1', sid: 's1', cid: 'c1' }, TEST_SECRET)
    expect(await verifyAccessToken(t, TEST_SECRET)).toEqual({ sub: 'u1', sid: 's1', cid: 'c1' })
    expect(await verifyAccessToken(t, 'another-secret-that-is-also-long-enough')).toBeNull()
    expect(await verifyAccessToken(t.slice(0, -2) + 'xx', TEST_SECRET)).toBeNull()
  })

  it('makes long random tokens and stores only hashes', () => {
    const t = randomToken()
    expect(t.length).toBeGreaterThanOrEqual(43)
    expect(sha256(t)).not.toContain(t)
  })

  it('uses a cross-site, script-proof cookie in production', () => {
    expect(refreshCookieOptions(true)).toMatchObject({ httpOnly: true, secure: true, sameSite: 'none', path: '/api/v1/auth' })
    expect(refreshCookieOptions(false)).toMatchObject({ httpOnly: true, secure: false, sameSite: 'lax' })
  })
})

describe('roles', () => {
  it('gives each role only its permissions', () => {
    expect(can('owner', 'ownership.transfer')).toBe(true)
    expect(can('admin', 'ownership.transfer')).toBe(false)
    expect(can('admin', 'team.manage')).toBe(true)
    expect(can('treasurer', 'payments.approve')).toBe(true)
    expect(can('treasurer', 'settings.manage')).toBe(false)
    expect(can('member', 'reports.view')).toBe(false)
    expect(can(undefined, 'reports.view')).toBe(false)
  })
})
