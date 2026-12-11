import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowRight, HeartHandshake, MapPin, Phone, Pin } from 'lucide-react'
import { useCampaigns, useCommunity, useNotices, useSlug, useSummary } from '../../api/hooks'
import { CURRENT_YEAR } from '../../mocks/data'
import { Card, Progress } from '../../components/ui'
import { useLocalName } from '../../components/common'
import { date, money, num, pct } from '../../lib/format'

export default function Home() {
  const { t, i18n } = useTranslation()
  const slug = useSlug()
  const { data: community } = useCommunity()
  const name = useLocalName(community)
  const { data: s } = useSummary(CURRENT_YEAR)
  const { data: notices } = useNotices()
  const { data: campaigns } = useCampaigns()
  if (!community) return null
  const m = community.modules
  const tagline = i18n.language === 'bn' ? community.tagline.bn : community.tagline.en

  return (
    <>
      <section className="relative overflow-hidden bg-brand text-white">
        <div className="absolute inset-0 opacity-20" style={{ background: 'radial-gradient(circle at 85% 20%, var(--accent), transparent 45%)' }} />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm">
            <MapPin size={14} /> {community.contact.address}
          </p>
          <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{name}</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/85">{tagline}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {m.donations && (
              <Link to={`/c/${slug}/donate`} className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3 font-semibold text-slate-900 hover:brightness-95">
                <HeartHandshake size={18} /> {t('home.donateCta')}
              </Link>
            )}
            {m.expenses && (
              <Link to={`/c/${slug}/finances`} className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-6 py-3 font-medium hover:bg-white/25">
                {t('home.seeFinances')} <ArrowRight size={16} />
              </Link>
            )}
          </div>
        </div>
      </section>

      {s && community.visibility.finances === 'public' && (
        <section className="mx-auto -mt-10 grid max-w-6xl grid-cols-2 gap-3 px-4 sm:grid-cols-4">
          {[
            [t('home.collected'), money(s.collected + s.donations)],
            [t('home.spent'), money(s.spent)],
            [t('home.balance'), money(s.balance)],
            [t('home.members'), num(s.members)],
          ].map(([label, value]) => (
            <Card key={label} className="relative p-4 shadow-sm">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
            </Card>
          ))}
        </section>
      )}

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 lg:grid-cols-3">
        {m.campaigns && (
          <section className="lg:col-span-2">
            <h2 className="mb-4 text-xl font-semibold">{t('home.campaigns')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {campaigns?.map((c) => (
                <Card key={c.id} className="flex flex-col">
                  <h3 className="font-semibold">{c.title}</h3>
                  <p className="mt-1 flex-1 text-sm text-slate-600">{c.description}</p>
                  <div className="mt-4">
                    <Progress value={pct(c.raised, c.goal)} />
                    <div className="mt-2 flex justify-between text-sm">
                      <span className="text-slate-600">{t('home.raisedOf', { raised: money(c.raised), goal: money(c.goal) })}</span>
                      <span className="font-semibold">{num(pct(c.raised, c.goal))}%</span>
                    </div>
                  </div>
                  {m.donations && (
                    <Link to={`/c/${slug}/donate?campaign=${c.id}`} className="mt-4 text-sm font-medium text-brand hover:underline">
                      {t('home.donateCta')} →
                    </Link>
                  )}
                </Card>
              ))}
            </div>
          </section>
        )}

        {m.notices && (
          <section>
            <h2 className="mb-4 text-xl font-semibold">{t('home.notices')}</h2>
            <div className="space-y-3">
              {notices?.slice(0, 4).map((n) => (
                <Card key={n.id} className="p-4">
                  <div className="flex items-start gap-2">
                    {n.pinned && <Pin size={14} className="mt-1 shrink-0 text-accent" />}
                    <div>
                      <h3 className="font-medium">{n.title}</h3>
                      <p className="mt-1 text-sm text-slate-600">{n.body}</p>
                      <p className="mt-2 text-xs text-slate-400">{date(n.date)}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>

      <section className="mx-auto max-w-6xl px-4">
        <Card className="flex flex-wrap items-center gap-6 bg-brand-soft ring-0">
          <div className="flex-1">
            <h2 className="text-lg font-semibold">{t('home.contact')}</h2>
            <p className="text-sm text-slate-600">{t('home.hours')}: {community.contact.hours}</p>
          </div>
          {community.contact.phones.slice(0, 2).map((p) => (
            <a key={p.number} href={`tel:${p.number}`} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium ring-1 ring-slate-200">
              <Phone size={16} className="text-brand" /> {p.number} <span className="text-slate-400">({p.name})</span>
            </a>
          ))}
        </Card>
      </section>
    </>
  )
}
