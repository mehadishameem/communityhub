import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto'

/**
 * Password hashing with scrypt (built into Node, memory-hard, recommended by OWASP alongside
 * Argon2id). Stored as: scrypt$N$r$p$salt$hash (base64url). The parameters travel with the hash,
 * so they can be raised later without breaking old passwords.
 */
const N = 2 ** 15
const R = 8
const P = 1
const KEYLEN = 32
const MAXMEM = 64 * 1024 * 1024

const scrypt = (pw: string, salt: Buffer, n: number, r: number, p: number) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(pw.normalize('NFKC'), salt, KEYLEN, { N: n, r, p, maxmem: MAXMEM } as ScryptOptions, (err, key) => (err ? reject(err) : resolve(key))),
  )

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, N, R, P)
  return ['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$')
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split('$')
  if (alg !== 'scrypt' || !salt || !hash) return false
  const key = await scrypt(password, Buffer.from(salt, 'base64url'), Number(n), Number(r), Number(p))
  const expected = Buffer.from(hash, 'base64url')
  return key.length === expected.length && timingSafeEqual(key, expected)
}

/** Used when the login name is unknown, so a wrong name takes as long as a wrong password. */
let dummy: string | undefined
export async function burnTime(password: string) {
  dummy ??= await hashPassword('not-a-real-password')
  await verifyPassword(password, dummy)
}

const COMMON = new Set(['12345678', '123456789', '1234567890', 'password', 'password1', 'qwerty123', '11111111', '00000000', 'bangladesh', 'iloveyou', 'abcd1234', '12341234'])

/** Returns a reason the password is too weak, or null if it is fine. */
export function weakPassword(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters'
  if (password.length > 200) return 'Use at most 200 characters'
  if (COMMON.has(password.toLowerCase())) return 'This password is too common. Choose another.'
  return null
}
