import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Eye, Palette, Wallet } from 'lucide-react'
import { LangToggle } from '../../components/common'

export default function Landing() {
  const { t } = useTranslation()
  const features = [
    { icon: Eye, title: t('platform.f1'), body: t('platform.f1d') },
    { icon: Wallet, title: t('platform.f2'), body: t('platform.f2d') },
    { icon: Palette, title: t('platform.f3'), body: t('platform.f3d') },
  ]
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex h-16 max-w-6xl items-center px-4">
        <span className="text-lg font-bold tracking-tight">Community<span className="text-brand">Hub</span></span>
        <div className="ml-auto flex items-center gap-2">
          <LangToggle />
          <Link to="/start" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white">{t('platform.start')}</Link>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:pt-20">
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">{t('platform.hero')}</h1>
        <p className="mt-5 max-w-2xl text-lg text-slate-600">{t('platform.heroSub')}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/start" className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-ink">
            {t('platform.start')} <ArrowRight size={18} />
          </Link>
          <Link to="/c/gunaighor" className="inline-flex items-center gap-2 rounded-xl px-6 py-3 font-medium ring-1 ring-slate-300 hover:bg-slate-50">
            {t('platform.demo')}
          </Link>
        </div>
      </section>
      <section className="border-t border-slate-100 bg-slate-50">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title}>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand"><f.icon size={20} /></span>
              <h2 className="font-semibold">{f.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
