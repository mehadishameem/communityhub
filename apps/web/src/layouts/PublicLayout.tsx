import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Clock, Mail, MapPin, Menu, Phone, X } from 'lucide-react'
import { useCommunity, useSlug } from '../api/hooks'
import { useSession } from '../lib/session'
import { BrandTheme, DemoBanner, LangToggle, Logo, ServerWaking, useL, useLocalName } from '../components/common'
import { ApiError } from '../api/client'
import { Card, Loading } from '../components/ui'
import { cn } from '../lib/cn'
import { yearStr } from '../lib/format'

export default function PublicLayout() {
  const { t } = useTranslation()
  const slug = useSlug()
  const l = useL()
  const { data: community, isLoading, isError, error, refetch } = useCommunity()
  const { session: anySession } = useSession()
  // One login per browser: a login to another community doesn't count here.
  const session = anySession && (!anySession.community || anySession.community === slug) ? anySession : null
  const name = useLocalName(community)
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  if (isError && !community) return error instanceof ApiError && error.status === 404 ? <CommunityNotFound /> : <ServerWaking onRetry={() => void refetch()} />
  if (isLoading || !community) return <Loading variant="page" label={t('common.loading')} />
  // A new community waiting for approval: visitors only see a notice (and the login page).
  const waiting = community.status === 'pending' && !session && !/\/(login|forgot|invite)(\/|$)/.test(pathname)

  const home = `/c/${slug}`
  const links = [
    { to: `${home}#about`, label: t('nav.about'), show: true },
    { to: `${home}#work`, label: t('nav.work'), show: true },
    { to: `${home}/contributions`, label: t('nav.contributions'), show: community.modules.dues || community.modules.donations },
    { to: `${home}/finances`, label: t('nav.transparency'), show: community.modules.expenses },
    { to: `${home}/blood`, label: t('blood.nav'), show: community.modules.blood },
  ].filter((x) => x.show)

  const dashLink = session ? (session.role === 'member' ? `${home}/me` : `${home}/admin`) : `${home}/login`

  return (
    <div className="flex min-h-screen min-h-dvh flex-col">
      <BrandTheme community={community} />
      <DemoBanner />
      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Link to={home} className="flex min-w-0 items-center gap-3">
            <Logo community={community} size={34} />
            <span className="truncate font-display text-[17px] font-semibold leading-tight text-ink">{name}</span>
          </Link>
          <nav className="ml-auto hidden items-center gap-0.5 xl:flex">
            {links.map((x) => (
              <NavLink
                key={x.to}
                to={x.to}
                end
                className={({ isActive }) => cn('whitespace-nowrap rounded-full px-3.5 py-2 text-sm', isActive && !x.to.includes('#') ? 'font-medium text-brand' : 'text-muted hover:text-ink')}
              >
                {x.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1 xl:ml-2">
            <LangToggle />
            <Link to={dashLink} className="hidden whitespace-nowrap rounded-full px-3.5 py-2 text-sm text-muted hover:text-ink sm:inline-flex">
              {session ? `${t('nav.dashboard')} · ${session.name}` : t('nav.login')}
            </Link>
            {community.modules.donations && (
              <Link to={`${home}/donate`} className="hidden whitespace-nowrap rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white hover:brightness-95 sm:inline-flex">
                {t('nav.donate')}
              </Link>
            )}
            <button className="rounded-full p-2 xl:hidden" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-line bg-paper px-4 py-3 xl:hidden" onClick={() => setOpen(false)}>
            {links.map((x) => (
              <Link key={x.to} to={x.to} className="block rounded-lg px-3 py-3 text-[17px] text-ink hover:bg-paper-2">{x.label}</Link>
            ))}
            <Link to={dashLink} className="block rounded-lg px-3 py-3 text-[17px] text-ink hover:bg-paper-2">{session ? t('nav.dashboard') : t('nav.login')}</Link>
            {community.modules.donations && <Link to={`${home}/donate`} className="mt-2 block rounded-full bg-accent px-3 py-3 text-center font-semibold text-white">{t('nav.donate')}</Link>}
          </nav>
        )}
      </header>
      <main className="flex-1">
        {waiting ? (
          <div className="mx-auto max-w-md px-4 py-16">
            <Card className="space-y-3 p-6 text-center sm:p-8">
              <Clock className="mx-auto text-brand" size={32} />
              <h1 className="text-xl font-semibold">{t('platform.pendingTitle')}</h1>
              <p className="text-sm text-muted">{t('platform.pendingVisitor')}</p>
            </Card>
          </div>
        ) : (
          <Outlet />
        )}
      </main>
      <footer className="mt-auto bg-ink text-white/80">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Logo community={community} size={40} />
              <span className="font-display text-xl font-semibold text-white">{name}</span>
            </div>
            {l(community.tagline) && <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/65">{l(community.tagline)}</p>}
          </div>
          <div className="space-y-3 text-sm">
            {community.contact.address && <p className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-accent" /> <span>{community.contact.address}{community.contact.mapUrl && <> · <a href={community.contact.mapUrl} target="_blank" rel="noopener noreferrer" className="-my-2 py-2 text-white underline-offset-2 hover:underline">{t('home.seeMap')}</a></>}</span></p>}
            {community.contact.email && <p className="flex gap-2"><Mail size={16} className="mt-0.5 shrink-0 text-accent" /> <a href={`mailto:${community.contact.email}`} className="-my-2 py-2">{community.contact.email}</a></p>}
            {community.contact.phones.map((p) => (
              <p key={p.number} className="flex gap-2"><Phone size={16} className="mt-0.5 shrink-0 text-accent" /> <a href={`tel:${p.number}`} className="-my-2 py-2">{p.number}</a> <span className="text-white/50">· {p.name}</span></p>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-4 text-sm md:flex md:flex-col md:gap-2">
            {links.map((x) => <Link key={x.to} to={x.to} className="py-2 hover:text-white md:py-0">{x.label}</Link>)}
            {community.modules.donations && <Link to={`${home}/donate`} className="py-2 hover:text-white md:py-0">{t('nav.donate')}</Link>}
            <Link to={dashLink} className="py-2 hover:text-white md:py-0">{session ? t('nav.dashboard') : t('nav.login')}</Link>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-5 text-xs text-white/45">
            <span>© {yearStr(new Date().getFullYear())} {name}</span>
            <Link to="/" className="hover:text-white/80">Powered by CommunityHub</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

function CommunityNotFound() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card className="space-y-3 p-6 text-center sm:p-8">
        <h1 className="text-xl font-semibold">{t('platform.notFound')}</h1>
        <p className="text-sm text-muted">{t('platform.notFoundBody')}</p>
        <Link to="/#communities" className="inline-block text-sm font-medium text-brand hover:underline">{t('platform.directory')}</Link>
      </Card>
    </div>
  )
}
