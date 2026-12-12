import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'

/** Google's public keys (cached by jose). Tests swap in their own. */
let keys: JWTVerifyGetKey = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export const useGoogleKeys = (k: JWTVerifyGetKey) => {
  keys = k
}

export interface GoogleIdentity {
  sub: string
  email?: string
  name?: string
}

/**
 * Checks a "Sign in with Google" ID token: signed by Google, for our client ID, not expired, and
 * with a verified email. Returns null for anything else.
 */
export async function verifyGoogleToken(token: string, clientId: string): Promise<GoogleIdentity | null> {
  try {
    const { payload } = await jwtVerify(token, keys, { audience: clientId, issuer: ['https://accounts.google.com', 'accounts.google.com'] })
    if (!payload.sub || payload.email_verified !== true) return null
    return { sub: payload.sub, email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined, name: typeof payload.name === 'string' ? payload.name : undefined }
  } catch {
    return null
  }
}
