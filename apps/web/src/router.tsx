import type { RouteObject } from 'react-router'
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
import Blood from './pages/phase2/Blood'
import Events from './pages/phase2/Events'
import Receipt from './pages/phase2/Receipt'
import { HelpAdmin, HelpApply } from './pages/phase2/Help'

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
      { path: 'blood', element: <Blood /> },
      { path: 'help', element: <HelpApply /> },
      { path: 'events', element: <Events /> },
    ],
  },
  { path: '/c/:slug/receipt/:kind/:id', element: <Receipt /> },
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
      { path: 'blood', element: <Blood inDashboard /> },
      { path: 'help', element: <HelpAdmin /> },
      { path: 'events', element: <Events inDashboard /> },
    ],
  },
]

/** Every page sits under one error boundary, so a crash shows a friendly message. */
export const routes: RouteObject[] = [{ errorElement: <CrashPage />, children: pages }]
