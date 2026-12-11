import { createContext, useContext, useState, type ReactNode } from 'react'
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
  signIn: (s: Session) => void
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
  const signIn = (s: Session) => {
    window.localStorage.setItem(KEY, JSON.stringify(s))
    setSession(s)
  }
  const signOut = () => {
    window.localStorage.removeItem(KEY)
    setSession(null)
  }
  return <SessionContext.Provider value={{ session, signIn, signOut }}>{children}</SessionContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSession = () => useContext(SessionContext)

/** Renders children only when the signed-in role has the permission. */
export function Can({ perm, children }: { perm: Permission; children: ReactNode }) {
  const { session } = useSession()
  return can(session, perm) ? <>{children}</> : null
}
