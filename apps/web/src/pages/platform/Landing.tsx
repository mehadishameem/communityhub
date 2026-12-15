import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Eye, Palette, Wallet } from 'lucide-react'
import { LangToggle } from '../../components/common'
import { useDirectory } from '../../api/hooks'
import { api, DEMO } from '../../api/client'
import { Loading } from '../../components/ui'

/** CommunityHub's own addresses. Any other address is a community's custom domain. */
const isPlatformHost = (host: string) =>
  DEMO || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.vercel.app') || host === (import.meta.env.VITE_PLATFORM_HOST ?? '')

/** On a community's own domain (like gunaighor.org), the root opens that community. */
function useCustomDomain() {
  const navigate = useNavigate()
  const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost'
  const [checking, setChecking] = useState(!isPlatformHost(host))
  useEffect(() => {
    if (!checking) return
    api<{ slug: string }>(`/domains/${encodeURIComponent(host)}`)
      .then((d) => navigate(`/c/${d.slug}`, { replace: true }))
      .catch(() => setChecking(false))
  }, [checking, host, navigate])
  return checking
}

function Directory() {
  const { t, i18n } = useTranslation()
  const { data, isLoading } = useDirectory()
  if (isLoading) return <Loading />
  if (!data?.length) return <p className="text-sm text-muted">{t('platform.directoryEmpty')}</p>
  const pick = (v?: { en: string; bn: string }) => (v ? (i18n.language === 'bn' ? v.bn || v.en : v.en || v.bn) : '')
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((c) => (
        <li key={c.slug} className="min-w-0">
          <Link to={`/c/${c.slug}`} className="flex items-center gap-3 rounded-xl bg-white p-4 ring-1 ring-line hover:ring-brand">
            {c.logoUrl ? (
              <img src={c.logoUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg object-contain" />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ background: c.brand }}>{c.logoText}</span>
            )}
            <span className="min-w-0">
              <span className="block truncate font-semibold">{pick(c.name)}</span>
              {pick(c.tagline) && <span className="block truncate text-sm text-muted">{pick(c.tagline)}</span>}
            </span>
            <ArrowRight size={16} className="ml-auto shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function Landing() {
  const { t } = useTranslation()
  const checkingDomain = useCustomDomain()
  const features = [
    { icon: Eye, title: t('platform.f1'), body: t('platform.f1d') },
    { icon: Wallet, title: t('platform.f2'), body: t('platform.f2d') },
    { icon: Palette, title: t('platform.f3'), body: t('platform.f3d') },
  ]
  if (checkingDomain) return <Loading variant="page" />
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex h-16 max-w-6xl items-center px-4">
        <span className="text-lg font-bold tracking-tight">Community<span className="text-brand">Hub</span></span>
        <div className="ml-auto flex items-center gap-2">
          <LangToggle />
          <Link to="/start" className="hidden rounded-xl bg-ink px-4 py-2 text-sm font-medium text-white sm:inline-block">{t('platform.start')}</Link>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:pt-20">
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">{t('platform.hero')}</h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">{t('platform.heroSub')}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/start" className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-ink">
            {t('platform.start')} <ArrowRight size={18} />
          </Link>
          <a href="#communities" className="inline-flex items-center gap-2 rounded-xl px-6 py-3 font-medium ring-1 ring-line hover:bg-paper">
            {t('platform.directory')}
          </a>
        </div>
      </section>
      <section className="border-t border-line/60 bg-paper">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title}>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand"><f.icon size={20} /></span>
              <h2 className="font-semibold">{f.title}</h2>
              <p className="mt-1 text-sm text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </section>
      <section id="communities" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="mb-6 text-2xl font-semibold">{t('platform.directory')}</h2>
        <Directory />
      </section>
    </div>
  )
}
