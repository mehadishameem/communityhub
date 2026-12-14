import { useEffect, useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigationType, type RouteObject } from 'react-router'
import PublicLayout from './layouts/PublicLayout'
import DashboardLayout from './layouts/DashboardLayout'
import { CrashPage, ModuleGate } from './components/common'
import Landing from './pages/platform/Landing'
import Setup from './pages/platform/Setup'
import Home from './pages/public/Home'
import Contributions from './pages/public/Contributions'
import Finances from './pages/public/Finances'
import Donate from './pages/public/Donate'
import Contact from './pages/public/Contact'
import Login from './pages/public/Login'
import MyDues from './pages/member/MyDues'
import MemberCard from './pages/member/MemberCard'
import Dashboard from './pages/admin/Dashboard'
import DuesGrid from './pages/admin/DuesGrid'
import History from './pages/admin/History'
import Approvals from './pages/admin/Approvals'
import Members from './pages/admin/Members'
import Expenses from './pages/admin/Expenses'
import Reports from './pages/admin/Reports'
import Notices from './pages/admin/Notices'
import Settings from './pages/admin/Settings'
import More from './pages/admin/More'
import Gifts from './pages/admin/Gifts'
import Account from './pages/member/Account'
import Platform from './pages/admin/Platform'
import Team from './pages/admin/Team'
import Invite from './pages/public/Invite'
import Forgot from './pages/public/Forgot'
import Blood from './pages/public/Blood'

const pages: RouteObject[] = [
  { path: '/', element: <Landing /> },
  { path: '/start', element: <Setup /> },
  {
    path: '/c/:slug',
    element: <PublicLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'contributions', element: <ModuleGate module="dues"><Contributions /></ModuleGate> },
      { path: 'finances', element: <ModuleGate module="expenses"><Finances /></ModuleGate> },
      { path: 'donate', element: <ModuleGate module="donations"><Donate /></ModuleGate> },
      { path: 'contact', element: <Contact /> },
      { path: 'login', element: <Login /> },
      { path: 'forgot', element: <Forgot /> },
      { path: 'invite/:token', element: <Invite /> },
      { path: 'blood', element: <ModuleGate module="blood"><Blood /></ModuleGate> },
    ],
  },
  {
    path: '/c/:slug/me',
    element: <DashboardLayout />,
    children: [
      { index: true, element: <MyDues /> },
      { path: 'card', element: <MemberCard /> },
      { path: 'account', element: <Account /> },
    ],
  },
  {
    path: '/c/:slug/admin',
    element: <DashboardLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'dues', element: <ModuleGate module="dues"><DuesGrid /></ModuleGate> },
      { path: 'approvals', element: <ModuleGate module="dues"><Approvals /></ModuleGate> },
      { path: 'gifts', element: <ModuleGate module="donations"><Gifts /></ModuleGate> },
      { path: 'members', element: <ModuleGate module="members"><Members /></ModuleGate> },
      { path: 'expenses', element: <ModuleGate module="expenses"><Expenses /></ModuleGate> },
      { path: 'reports', element: <ModuleGate module="reports"><Reports /></ModuleGate> },
      { path: 'notices', element: <ModuleGate module="notices"><Notices /></ModuleGate> },
      { path: 'settings', element: <Settings /> },
      { path: 'team', element: <Team /> },
      { path: 'platform', element: <Platform /> },
      { path: 'account', element: <Account /> },
      { path: 'more', element: <More /> },
      { path: 'history', element: <History /> },
      { path: 'blood', element: <ModuleGate module="blood"><Blood inDashboard /></ModuleGate> },
    ],
  },
]

/**
 * A new page opens at the top; Back returns to where you were on that page. Changing only the
 * ?part of the address (opening a pop-up, a tab) keeps your place. Phones used to keep the old
 * page's scroll position on the new page, partly because the site scrolls smoothly: page changes
 * jump instead.
 */
function Root() {
  const loc = useLocation()
  const type = useNavigationType()
  const saved = useRef(new Map<string, number>())
  const lastPath = useRef(loc.pathname)
  const current = useRef(loc.key)

  // Remember where each visited page was scrolled to. Scroll events arrive a moment late, so they
  // are filed under whichever page is showing when they arrive.
  useEffect(() => {
    const onScroll = () => saved.current.set(current.current, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    current.current = loc.key
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    const samePage = lastPath.current === loc.pathname
    lastPath.current = loc.pathname
    if (type !== 'POP') {
      if (!samePage) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      return
    }
    // Back/forward: the page may still be loading, so try again a few times until it is tall enough.
    const y = saved.current.get(loc.key) ?? 0
    let tries = 0
    const go = () => {
      window.scrollTo({ top: y, left: 0, behavior: 'instant' })
      if (Math.abs(window.scrollY - y) > 2 && ++tries < 20) timer = setTimeout(go, 50)
    }
    let timer = setTimeout(go, 0)
    return () => clearTimeout(timer)
  }, [loc.key, loc.pathname, type])

  return <Outlet />
}

/** Every page sits under one error boundary, so a crash shows a friendly message. */
export const routes: RouteObject[] = [{ element: <Root />, errorElement: <CrashPage />, children: pages }]
