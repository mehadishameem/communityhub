import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { logout, setAccessToken, setLoggedOutHandler, setRefreshedHandler } from '../api/client'
import type { Permission, RoleKey, Session } from '../api/types'

const ROLE_PERMISSIONS: Record<RoleKey, Permission[]> = {
  owner: ['members.manage', 'payments.record', 'payments.approve', 'expenses.create', 'reports.view', 'settings.manage'],
  admin: ['members.manage', 'payments.record', 'payments.approve', 'expenses.create', 'reports.view', 'settings.manage'],
  treasurer: ['payments.record', 'payments.approve', 'expenses.create', 'reports.view'],
  member: [],
}

export const can = (session: Session | null, perm: Permission) =>
  !!session && ROLE_PERMISSIONS[session.role].includes(perm)

interface Ctx {
  session: Session | null
  /** Accepts the API's login reply; its access token is kept in memory only. */
  signIn: (s: Session & { accessToken?: string }) => void
  signOut: () => void
}

const SessionContext = createContext<Ctx>({ session: null, signIn: () => {}, signOut: () => {} })
const KEY = 'communityhub-session'

export function SessionProvider({ children, initial }: { children: ReactNode; initial?: Session | null }) {
  const [session, setSession] = useState<Session | null>(() => {
    if (initial !== undefined) return initial
    try {
      return JSON.parse(window.localStorage.getItem(KEY) ?? 'null')
    } catch {
      return null
    }
  })
  const signIn = (s: Session & { accessToken?: string }) => {
    if (s.accessToken) setAccessToken(s.accessToken)
    // Only the name and role are remembered across reloads; the login itself is the server's cookie.
    const keep: Session = { name: s.name, role: s.role, memberId: s.memberId, community: s.community, platformAdmin: s.platformAdmin }
    window.localStorage.setItem(KEY, JSON.stringify(keep))
    setSession(keep)
  }
  const qc = useQueryClient()
  const forget = useCallback(() => {
    window.localStorage.removeItem(KEY)
    setAccessToken(null)
    setSession(null)
    // Private data (phones, unconfirmed payments) must not stay on the device after logout.
    qc.clear()
  }, [qc])
  const signOut = () => {
    void logout()
    forget()
  }
  useEffect(() => {
    setLoggedOutHandler(forget)
    setRefreshedHandler((s) => {
      const keep: Session = { name: s.name, role: s.role as Session['role'], memberId: s.memberId, community: s.community, platformAdmin: s.platformAdmin }
      window.localStorage.setItem(KEY, JSON.stringify(keep))
      setSession((old) => (old && JSON.stringify(old) === JSON.stringify(keep) ? old : keep))
    })
  }, [forget])
  return <SessionContext.Provider value={{ session, signIn, signOut }}>{children}</SessionContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSession = () => useContext(SessionContext)

/** Renders children only when the signed-in role has the permission. */
export function Can({ perm, children }: { perm: Permission; children: ReactNode }) {
  const { session } = useSession()
  return can(session, perm) ? <>{children}</> : null
}
