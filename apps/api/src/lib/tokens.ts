import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'

export const ACCESS_TTL_SECONDS = 15 * 60
export const REFRESH_TTL_DAYS = 30

/** Random secret for refresh tokens, invite links and reset links. Only its hash is stored. */
export const randomToken = () => randomBytes(32).toString('base64url')
export const sha256 = (v: string) => createHash('sha256').update(v).digest('base64url')

export interface AccessClaims {
  sub: string // user id
  sid: string // session id
  cid: string // community id
}

const key = (secret: string) => new TextEncoder().encode(secret)

export async function signAccessToken(claims: AccessClaims, secret: string) {
  return new SignJWT({ sid: claims.sid, cid: claims.cid })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setIssuer('communityhub')
    .setAudience('communityhub-app')
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(key(secret))
}

export async function verifyAccessToken(token: string, secret: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret), { issuer: 'communityhub', audience: 'communityhub-app', algorithms: ['HS256'] })
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string' || typeof payload.cid !== 'string') return null
    return { sub: payload.sub, sid: payload.sid, cid: payload.cid }
  } catch {
    return null
  }
}
