import type { CookieOptions, Request, Response } from 'express'
import { REFRESH_TTL_DAYS } from '../../lib/tokens.js'

export const REFRESH_COOKIE = 'ch_rt'

/**
 * The refresh token lives only in an httpOnly cookie (page scripts can't read it).
 * In production the app (Vercel) and API (Render) are on different sites, so the cookie must be
 * SameSite=None + Secure; CSRF is blocked by requiring a custom header that only our own origin
 * may send (see requireAppHeader).
 */
export const refreshCookieOptions = (production: boolean): CookieOptions => ({
  httpOnly: true,
  secure: production,
  sameSite: production ? 'none' : 'lax',
  path: '/api/v1/auth',
  maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
})

export const setRefreshCookie = (res: Response, token: string, production: boolean) => res.cookie(REFRESH_COOKIE, token, refreshCookieOptions(production))

export const clearRefreshCookie = (res: Response, production: boolean) => {
  const { maxAge: _ignored, ...opts } = refreshCookieOptions(production)
  res.clearCookie(REFRESH_COOKIE, opts)
}

export const readRefreshCookie = (req: Request): string | undefined => {
  const v = req.cookies?.[REFRESH_COOKIE]
  return typeof v === 'string' && v.length > 20 ? v : undefined
}
