/**
 * Talks to the API. On the live site the API is reached through the same address as the website
 * (Vercel forwards /api to the server), so the login cookie is a normal first-party cookie.
 *
 * DEMO mode (tests, or VITE_DEMO=1) uses the in-browser mock instead and needs no login tokens.
 */
export const DEMO = import.meta.env.MODE === 'test' || import.meta.env.VITE_DEMO === '1'

export class ApiError extends Error {
  status: number
  fields?: Record<string, string>
  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

const ORIGIN = typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
const SESSION_KEY = 'communityhub-session'

/** The short-lived access token lives only in memory, never in localStorage. */
let accessToken: string | null = null
export const setAccessToken = (token: string | null) => {
  accessToken = token
}

/** Called when the login has really ended (refresh refused), so the app can show "logged out". */
let onLoggedOut: (() => void) | null = null
export const setLoggedOutHandler = (fn: () => void) => {
  onLoggedOut = fn
}
/** Called after a refresh with the latest name and role. */
let onRefreshed: ((s: { name: string; role: string; memberId?: string; community?: string; platformAdmin?: boolean }) => void) | null = null
export const setRefreshedHandler = (fn: typeof onRefreshed) => {
  onRefreshed = fn
}

const hasSession = () => {
  try {
    return typeof window !== 'undefined' && !!window.localStorage.getItem(SESSION_KEY)
  } catch {
    return false
  }
}

let refreshing: Promise<boolean> | null = null

/** Swaps the refresh cookie for a new access token. Several callers share one request. */
export function refreshToken(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await track(fetch(new URL('/api/v1/auth/refresh', ORIGIN), { method: 'POST', credentials: 'same-origin', headers: { 'X-CommunityHub': '1' } }))
      if (!res.ok) return false
      const data = (await res.json()) as { accessToken: string; name: string; role: string; memberId?: string }
      accessToken = data.accessToken
      onRefreshed?.(data)
      return true
    } catch {
      return false
    } finally {
      setTimeout(() => (refreshing = null), 0)
    }
  })()
  return refreshing
}

/**
 * Counts API calls that are still waiting for an answer, so the app can tell visitors the free
 * server is waking up when a call takes more than a few seconds (see SlowServerNotice).
 */
let pending = 0
let pendingSince = 0
const pendingListeners = new Set<() => void>()
const notifyPending = () => pendingListeners.forEach((fn) => fn())
export const subscribePending = (fn: () => void) => {
  pendingListeners.add(fn)
  return () => void pendingListeners.delete(fn)
}
/** When the oldest call still running started (0 when nothing is running). */
export const getPendingSince = () => pendingSince
async function track<T>(work: Promise<T>): Promise<T> {
  if (pending++ === 0) {
    pendingSince = Date.now()
    notifyPending()
  }
  try {
    return await work
  } finally {
    if (--pending === 0) {
      pendingSince = 0
      notifyPending()
    }
  }
}

async function send(path: string, init?: { method?: string; body?: unknown }) {
  const headers: Record<string, string> = {}
  const file = init?.body instanceof Blob ? init.body : undefined
  if (file) headers['Content-Type'] = file.type || 'application/octet-stream'
  else if (init?.body !== undefined) headers['Content-Type'] = 'application/json'
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  const url = new URL(`/api/v1${path}`, ORIGIN)
  // Logged-in reads skip the shared edge cache (visitors' copies), so admins always see their changes.
  if (accessToken && (init?.method ?? 'GET') === 'GET') url.searchParams.set('_u', '1')
  const request = fetch(url, {
    method: init?.method ?? 'GET',
    headers,
    credentials: 'same-origin',
    body: file ?? (init?.body !== undefined ? JSON.stringify(init.body) : undefined),
  })
  // Only reads count: a big receipt upload is slow for its own reasons, not because the server sleeps.
  return file || init?.body !== undefined ? request : track(request)
}

/** The address of a file the API serves (receipts). */
export const apiUrl = (path: string) => `/api/v1${path}`

const isAuthPath = (path: string) => /\/auth\/(login|refresh|logout)$/.test(path) || path.includes('/invites/')

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  // Logged in earlier (page reload): get a token before asking for private data.
  if (!DEMO && !accessToken && hasSession() && !isAuthPath(path)) await refreshToken()
  let res = await send(path, init)
  if (!DEMO && res.status === 401 && hasSession() && !isAuthPath(path)) {
    if (await refreshToken()) res = await send(path, init)
    else onLoggedOut?.()
  }
  const text = await res.text().catch(() => '')
  let data: unknown = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    // Not JSON: usually a "waking up" or error page from the host while the server starts.
    // Treat it as a failure (retried) instead of handing the page an empty object.
    throw new ApiError(res.ok ? 503 : res.status, 'The server is starting. Please try again in a moment.')
  }
  if (!res.ok) {
    const err = (data as { error?: { message?: string; fields?: Record<string, string> } }).error
    throw new ApiError(res.status, err?.message ?? 'Something went wrong', err?.fields)
  }
  return data as T
}

/** A file from the API (for example the data export), with the same login handling as api(). */
export async function apiBlob(path: string): Promise<{ blob: Blob; filename?: string }> {
  if (!DEMO && !accessToken && hasSession()) await refreshToken()
  let res = await send(path)
  if (!DEMO && res.status === 401 && hasSession()) {
    if (await refreshToken()) res = await send(path)
    else onLoggedOut?.()
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new ApiError(res.status, (data as { error?: { message?: string } }).error?.message ?? 'Something went wrong')
  }
  const filename = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1]
  return { blob: await res.blob(), filename }
}

/** Ends the login on the server (cookie and session). */
export async function logout() {
  if (DEMO) return
  try {
    await fetch(new URL('/api/v1/auth/logout', ORIGIN), { method: 'POST', credentials: 'same-origin', headers: { 'X-CommunityHub': '1' } })
  } catch {
    /* logged out locally anyway */
  }
  accessToken = null
}
