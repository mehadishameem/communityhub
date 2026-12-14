import { Link, NavLink, Navigate, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import {
  History, BarChart3, Droplet, CheckCircle2, CircleUser, Clock, ShieldCheck, Gift, LayoutGrid, CreditCard, ExternalLink, Home, IdCard, LogOut, Megaphone, Receipt, Settings, UserCog, Users, Wallet,
} from 'lucide-react'
import type { ModuleKey, Permission } from '../api/types'
import { useCommunity, useMembers, usePayments, useSlug } from '../api/hooks'
import { can, useSession } from '../lib/session'
import { BrandTheme, DemoBanner, LangToggle, Logo, ServerWaking, useLocalName } from '../components/common'
import { Loading } from '../components/ui'
import { useDonors } from '../api/blood'
import { cn } from '../lib/cn'

interface Item {
  to: string
  label: string
  icon: typeof Home
  perm?: Permission
  module?: ModuleKey
  memberOnly?: boolean
  badge?: number
  end?: boolean
}

export default function DashboardLayout() {
  const { t } = useTranslation()
  const slug = useSlug()
  const { session, signOut } = useSession()
  const { data: community, isLoading, isError, refetch } = useCommunity()
  const name = useLocalName(community)
  const pending = usePayments({ status: 'submitted' })
  const { data: allMembers } = useMembers()
  const pendingMembers = allMembers?.filter((m) => m.status === 'pending').length
  // New blood donor offers waiting for the committee: checked every 20 seconds, shown as a red count.
  const staffBlood = !!session && session.role !== 'member' && can(session, 'members.manage')
  const donors = useDonors({ live: staffBlood, enabled: staffBlood })
  const pendingDonors = donors.data?.filter((d) => d.status === 'pending').length

  // One login per browser: a login to another community sends you to this one's login page.
  if (!session || (session.community && session.community !== slug)) return <Navigate to={`/c/${slug}/login`} replace />
  if (isError && !community) return <ServerWaking onRetry={() => void refetch()} />
  if (isLoading || !community) return <Loading variant="page" label={t('common.loading')} />

  const isMember = session.role === 'member'
  const a = `/c/${slug}/admin`
  const items: Item[] = isMember
    ? [
        { to: `/c/${slug}/me`, label: t('nav.myDues'), icon: Wallet, end: true, module: 'dues' },
        { to: `/c/${slug}/me/card`, label: t('nav.myCard'), icon: IdCard },
        { to: `/c/${slug}/blood`, label: t('blood.nav'), icon: Droplet, module: 'blood' },
        { to: `/c/${slug}/finances`, label: t('nav.transparency'), icon: BarChart3, module: 'expenses' },
        { to: `/c/${slug}/me/account`, label: t('account.title'), icon: CircleUser },
      ]
    : [
        { to: a, label: t('nav.dashboard'), icon: Home, end: true },
        { to: `${a}/dues`, label: t('nav.dues'), icon: CreditCard, perm: 'payments.record', module: 'dues' },
        { to: `${a}/approvals`, label: t('nav.approvals'), icon: CheckCircle2, perm: 'payments.approve', module: 'dues', badge: pending.data?.length },
        { to: `${a}/gifts`, label: t('nav.oneTime'), icon: Gift, perm: 'payments.record', module: 'donations' },
        { to: `${a}/members`, label: t('nav.members'), icon: Users, perm: 'members.manage', module: 'members', badge: pendingMembers },
        { to: `${a}/expenses`, label: t('nav.expenses'), icon: Receipt, perm: 'expenses.create', module: 'expenses' },
        { to: `${a}/reports`, label: t('nav.reports'), icon: BarChart3, perm: 'reports.view', module: 'reports' },
        { to: `${a}/notices`, label: t('nav.notices'), icon: Megaphone, perm: 'members.manage', module: 'notices' },
        { to: `${a}/blood`, label: t('blood.nav'), icon: Droplet, perm: 'members.manage', module: 'blood', badge: pendingDonors },
        { to: `${a}/history`, label: t('nav.history'), icon: History, perm: 'reports.view' },
        { to: `${a}/team`, label: t('nav.team'), icon: UserCog, perm: 'settings.manage' },
        { to: `${a}/settings`, label: t('nav.settings'), icon: Settings, perm: 'settings.manage' },
        ...(session.platformAdmin ? [{ to: `${a}/platform`, label: t('platform.admin'), icon: ShieldCheck }] : []),
        { to: `${a}/account`, label: t('account.title'), icon: CircleUser },
      ]
  const visible = items.filter((i) => (!i.perm || can(session, i.perm)) && (!i.module || community.modules[i.module]))
  const mobile: Item[] =
    visible.length > 5
      ? [...visible.slice(0, 4), { to: `${a}/more`, label: t('nav.more'), icon: LayoutGrid, badge: visible.slice(4).reduce((n, i) => n + (i.badge ?? 0), 0) }]
      : visible

  const navCls = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm',
      isActive ? 'bg-brand-soft font-medium text-brand-ink' : 'text-muted hover:bg-paper-2',
    )

  return (
    <div className="min-h-screen">
      <BrandTheme community={community} />
      <DemoBanner />
      <div className="flex">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-white p-4 lg:flex">
          <Link to={`/c/${slug}`} className="mb-6 flex items-center gap-2.5 px-2">
            <Logo community={community} />
            <span className="line-clamp-2 text-sm font-semibold leading-tight">{name}</span>
          </Link>
          <nav className="flex-1 space-y-1">
            {visible.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end} className={navCls}>
                <i.icon size={18} />
                <span className="flex-1">{i.label}</span>
                {!!i.badge && <span className="rounded-full bg-accent px-2 text-xs font-semibold text-ink">{i.badge}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="space-y-1 border-t border-line pt-3">
            <Link to={`/c/${slug}`} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted hover:bg-paper-2">
              <ExternalLink size={16} /> {t('nav.viewSite')}
            </Link>
            <div className="flex items-center justify-between px-1">
              <LangToggle />
              <button onClick={signOut} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-paper-2">
                <LogOut size={16} /> {t('nav.logout')}
              </button>
            </div>
            <p className="px-3 pt-1 text-xs text-muted/70">
              {session.name} · {t(`login.roles.${session.role}`)}
            </p>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-white/90 px-4 backdrop-blur lg:hidden">
            <Link to={`/c/${slug}`} className="flex min-w-0 items-center gap-2">
              <Logo community={community} size={30} />
              <span className="truncate text-sm font-semibold">{name}</span>
            </Link>
            <div className="ml-auto flex items-center">
              <LangToggle />
              <button onClick={signOut} aria-label={t('nav.logout')} className="rounded-lg p-2 text-muted hover:bg-paper-2">
                <LogOut size={18} />
              </button>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 lg:px-8 lg:pb-10">
            {community.status === 'pending' && (
              <div className="mb-6 flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
                <Clock size={18} className="mt-0.5 shrink-0" />
                <p><strong>{t('platform.pendingTitle')}.</strong> {t('platform.pendingOwner')}</p>
              </div>
            )}
            <Outlet />
          </main>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" style={{ gridTemplateColumns: `repeat(${mobile.length}, 1fr)` }}>
        {mobile.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end={i.end}
            className={({ isActive }) => cn('relative flex flex-col items-center gap-0.5 py-2 text-[11px]', isActive ? 'text-brand' : 'text-muted')}
          >
            <i.icon size={20} />
            <span className="truncate">{i.label}</span>
            {!!i.badge && <span className="absolute right-1/4 top-1 h-2 w-2 rounded-full bg-accent" />}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
