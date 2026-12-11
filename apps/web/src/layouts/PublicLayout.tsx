import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Menu, X } from 'lucide-react'
import { useCommunity, useSlug } from '../api/hooks'
import { useSession } from '../lib/session'
import { BrandTheme, DemoBanner, LangToggle, Logo, useLocalName } from '../components/common'
import { Loading } from '../components/ui'
import { cn } from '../lib/cn'

export default function PublicLayout() {
  const { t } = useTranslation()
  const slug = useSlug()
  const { data: community, isLoading } = useCommunity()
  const { session } = useSession()
  const name = useLocalName(community)
  const [open, setOpen] = useState(false)

  if (isLoading || !community) return <Loading label={t('common.loading')} />

  const links = [
    { to: `/c/${slug}`, label: t('nav.home'), end: true, show: true },
    { to: `/c/${slug}/contributions`, label: t('nav.contributions'), show: community.modules.dues },
    { to: `/c/${slug}/finances`, label: t('nav.transparency'), show: community.modules.expenses },
    { to: `/c/${slug}/donate`, label: t('nav.donate'), show: community.modules.donations },
    { to: `/c/${slug}/contact`, label: t('nav.contact'), show: true },
  ].filter((l) => l.show)

  const dashLink = session ? (session.role === 'member' ? `/c/${slug}/me` : `/c/${slug}/admin`) : `/c/${slug}/login`

  return (
    <div className="min-h-screen">
      <BrandTheme community={community} />
      <DemoBanner />
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Link to={`/c/${slug}`} className="flex min-w-0 items-center gap-2.5">
            <Logo community={community} />
            <span className="truncate font-semibold text-slate-900">{name}</span>
          </Link>
          <nav className="ml-auto hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn('rounded-lg px-3 py-2 text-sm', isActive ? 'bg-brand-soft font-medium text-brand-ink' : 'text-slate-600 hover:bg-slate-100')
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 md:ml-2">
            <LangToggle />
            <Link to={dashLink} className="hidden rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-ink sm:inline-flex">
              {session ? t('nav.dashboard') : t('nav.login')}
            </Link>
            <button className="rounded-lg p-2 md:hidden" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-slate-200 bg-white px-4 py-2 md:hidden" onClick={() => setOpen(false)}>
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className="block rounded-lg px-3 py-2.5 text-slate-700 hover:bg-slate-100">
                {l.label}
              </NavLink>
            ))}
            <Link to={dashLink} className="mt-1 block rounded-lg bg-brand px-3 py-2.5 text-center font-medium text-white">
              {session ? t('nav.dashboard') : t('nav.login')}
            </Link>
          </nav>
        )}
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="mt-16 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500">
          <span>© 2026 {name}</span>
          <Link to="/" className="hover:text-slate-700">Powered by CommunityHub</Link>
        </div>
      </footer>
    </div>
  )
}
