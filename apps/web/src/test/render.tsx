import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Session } from '../api/types'
import { routes } from '../router'
import { SessionProvider } from '../lib/session'

export function renderAt(path: string, session: Session | null = null) {
  // The demo server reads the signed-in session from storage, as in the browser.
  if (session) window.localStorage.setItem('communityhub-session', JSON.stringify(session))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(
    <QueryClientProvider client={qc}>
      <SessionProvider initial={session}>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>,
  )
  return { ...utils, router }
}

export const admin: Session = { name: 'Shameem', role: 'admin' }
export const treasurer: Session = { name: 'Motalib', role: 'treasurer' }
export const member: Session = { name: 'Farhana Yasmin', role: 'member', memberId: 'm6' }
