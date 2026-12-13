import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight, BookOpen, Check, Droplet, GraduationCap, HandHeart, Landmark, Package, Phone, Pin, Quote, Stethoscope, Trophy, Wrench,
} from 'lucide-react'
import type { ServiceIcon } from '../../api/types'
import { useCampaigns, useCommunity, useExpenses, useNotices, usePledges, useSlug, useSummary, allTime } from '../../api/hooks'
import { CURRENT_YEAR, TODAY } from '../../mocks/data'
import { Chapter, Progress } from '../../components/ui'
import { useL } from '../../components/common'
import { date, money, num, pct, yearStr } from '../../lib/format'

const ICONS: Record<ServiceIcon, typeof Package> = {
  relief: Package, education: GraduationCap, health: Stethoscope, blood: Droplet, water: Wrench,
  elderly: HandHeart, mosque: Landmark, sports: Trophy,
}

/** react-router does not scroll to #hash links by itself. */
function useScrollToHash() {
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }, [hash])
}

const isOpen = (c: { closed?: boolean; endsAt: string }) => !c.closed && new Date(c.endsAt) >= TODAY

export default function Home() {
  const { t, i18n } = useTranslation()
  const l = useL()
  const slug = useSlug()
  const { data: c } = useCommunity()
  const { data: s } = useSummary(CURRENT_YEAR)
  const { data: notices } = useNotices()
  const { data: campaigns } = useCampaigns()
  const { data: pledges } = usePledges()
  const expenses = useExpenses({ enabled: !!c && c.modules.expenses !== false && c.visibility.finances === 'public' })
  useScrollToHash()
  if (!c) return null
  const m = c.modules
  const k = c.content
  const home = `/c/${slug}`
  const chapters: string[] = []
  const n = () => num(chapters.push('x')).padStart(2, num(0))
  const showMoney = s && c.visibility.finances === 'public'
  const recent = m.expenses === false ? [] : [...(expenses.data ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2)

  return (
    <>
      {/* Hero */}
      <section className="grain relative overflow-hidden border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 pb-16 pt-14 sm:pt-20 lg:grid-cols-[1.25fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-sm text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {c.contact.address} · {t('home.since', { year: yearStr(k.foundedYear) })}
            </p>
            <h1 className="mt-6 font-display text-[2.6rem] font-semibold leading-[1.15] tracking-tight text-ink sm:text-6xl">
              {l(k.headline)}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">{l(k.intro)}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              {m.dues && (
                <Link to={`${home}/donate?tab=join`} className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3.5 font-semibold text-white hover:bg-brand-ink">
                  {t('home.becomeMember')} <ArrowRight size={18} />
                </Link>
              )}
              {m.donations && (
                <Link to={`${home}/donate`} className="inline-flex items-center gap-2 rounded-full border-2 border-ink px-6 py-3 font-semibold text-ink hover:bg-ink hover:text-white">
                  {t('home.giveOnce')}
                </Link>
              )}
            </div>
          </div>

          {!s && c.visibility.finances === 'public' && (
            <div className="relative space-y-5 rounded-2xl bg-white p-8 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)]" aria-busy="true">
              <div className="h-3 w-40 animate-pulse rounded-md bg-paper-2" />
              <div className="h-10 w-48 animate-pulse rounded-md bg-paper-2" />
              <div className="grid grid-cols-2 gap-4">
                <div className="h-8 animate-pulse rounded-md bg-paper-2" />
                <div className="h-8 animate-pulse rounded-md bg-paper-2" />
              </div>
            </div>
          )}
          {showMoney && (
            <div className="stitch-box relative rounded-2xl bg-white p-8 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)]">
              <p className="text-sm text-muted">{t('home.chapterImpact')} · {t('home.sinceStart')}</p>
              <dl className="mt-5 space-y-5">
                <div>
                  <dt className="text-sm text-muted">{t('home.collected')}</dt>
                  <dd className="font-display text-4xl font-semibold tabular-nums text-ink">{money(allTime(s).collected + allTime(s).donations)}</dd>
                </div>
                <div className="stitch text-line" />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-sm text-muted">{t('home.spent')}</dt>
                    <dd className="font-display text-2xl font-semibold tabular-nums text-accent">{money(allTime(s).spent)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted">{t('home.balance')}</dt>
                    <dd className="font-display text-2xl font-semibold tabular-nums text-brand">{money(allTime(s).balance)}</dd>
                  </div>
                </div>
              </dl>
              <Link to={`${home}/finances`} className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
                {t('home.seeAccounts')} <ArrowRight size={14} />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 01 About */}
      {(l(k.story) || l(k.quote.text)) && (
      <section id="about" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <Chapter n={n()} kicker={t('nav.about')} title={t('home.chapterAbout')} />
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
          <p className={i18n.language === 'en' ? 'text-xl leading-[1.9] text-ink/85 first-letter:float-left first-letter:mr-3 first-letter:font-display first-letter:text-6xl first-letter:font-semibold first-letter:leading-none first-letter:text-brand' : 'text-xl leading-[1.9] text-ink/85'}>
            {l(k.story)}
          </p>
          <div className="space-y-6">
            <figure className="rounded-2xl bg-brand p-8 text-white">
              <Quote className="text-accent" size={32} />
              <blockquote className="mt-4 font-display text-2xl leading-snug">{l(k.quote.text)}</blockquote>
              <figcaption className="mt-4 text-sm text-white/70">— {l(k.quote.by)}</figcaption>
            </figure>
            {s && (
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-line bg-white p-5">
                  <p className="font-display text-3xl font-semibold">{num(s.permanentMembers)}</p>
                  <p className="text-sm text-muted">{t('home.permanent')}</p>
                </div>
                <div className="rounded-xl border border-line bg-white p-5">
                  <p className="font-display text-3xl font-semibold">{num(s.supporters + s.contributors)}</p>
                  <p className="text-sm text-muted">{t('home.supporters')}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      )}

      {/* 02 Work */}
      {k.services.length > 0 && (
      <section id="work" className="scroll-mt-20 border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <Chapter n={n()} kicker={t('nav.work')} title={t('home.chapterWork')} />
          <div className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {k.services.map((sv) => {
              const Icon = ICONS[sv.icon] ?? BookOpen
              return (
                <div key={sv.title.en} className="border-t-2 border-ink pt-6">
                  <Icon className="text-accent" size={28} strokeWidth={1.75} />
                  <h3 className="mt-4 font-display text-xl font-semibold">{l(sv.title)}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{l(sv.body)}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>
      )}

      {/* 03 How money works */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <Chapter n={n()} title={t('home.chapterHow')} />
        <ol className="relative grid gap-10 md:grid-cols-4 md:gap-6">
          <span className="stitch absolute left-0 right-0 top-6 hidden text-accent/50 md:block" aria-hidden />
          {[1, 2, 3, 4].map((i) => (
            <li key={i} className="relative">
              <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-accent font-display text-xl font-semibold text-white ring-8 ring-paper">
                {num(i)}
              </span>
              <h3 className="mt-5 font-display text-xl font-semibold">{t(`home.how${i}`)}</h3>
              <p className="mt-2 leading-relaxed text-muted">{t(`home.how${i}d`)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 04 Impact */}
      {k.impact.length > 0 && (
      <section className="bg-brand text-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <Chapter n={n()} title={l(c.tagline)} light />
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
            {k.impact.map((x) => (
              <div key={x.label.en} className="border-l-2 border-accent pl-5">
                <p className="font-display text-5xl font-semibold">{x.value}</p>
                <p className="mt-2 text-white/75">{l(x.label)}</p>
              </div>
            ))}
          </div>
          {showMoney && (
            <div className="mt-16 rounded-2xl bg-white/10 p-6 sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <p className="text-white/75">{t('home.chapterImpact')} · {t('home.sinceStart')}</p>
                <Link to={`${home}/finances`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:underline">
                  {t('home.seeAccounts')} <ArrowRight size={14} />
                </Link>
              </div>
              <div className="mt-4 flex h-4 overflow-hidden rounded-full bg-white/15">
                <div className="bg-accent" style={{ width: `${pct(allTime(s).spent, allTime(s).collected + allTime(s).donations)}%` }} />
              </div>
              <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm">
                <span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-accent" />{t('home.spent')}: {money(allTime(s).spent)}</span>
                <span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-white/40" />{t('home.balance')}: {money(allTime(s).balance)}</span>
              </div>
            </div>
          )}
        </div>
      </section>
      )}

      {/* 05 Recent work: the two newest expenses (updates by itself when one is added), then any written stories */}
      {(recent.length > 0 || k.stories.length > 0) && (
      <section className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <Chapter n={n()} title={t('home.chapterStories')} />
        <ol className="space-y-0">
          {recent.map((e) => (
            <li key={e.id} className="grid gap-3 border-t border-line py-8 sm:grid-cols-[180px_1fr] sm:gap-10">
              <div>
                <p className="text-sm text-muted">{date(e.date)}</p>
                <span className="mt-2 inline-block rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">{t(`expenseCats.${e.category}`, { defaultValue: e.category })}</span>
              </div>
              <div>
                <h3 className="font-display text-2xl font-semibold">{e.title}</h3>
                {e.description && <p className="mt-2 max-w-2xl whitespace-pre-line leading-relaxed text-muted">{e.description}</p>}
                <p className="mt-3 text-sm">
                  <span className="font-semibold tabular-nums">{money(e.amount)}</span>
                  <span className="text-muted"> · {t('home.spentOnThis')}</span>
                  {m.expenses && <> · <Link to={`${home}/finances`} className="font-medium text-brand hover:underline">{t('home.seeAllSpending')} →</Link></>}
                </p>
              </div>
            </li>
          ))}
          {k.stories.map((st) => (
            <li key={st.title.en || st.title.bn} className="grid gap-3 border-t border-line py-8 sm:grid-cols-[180px_1fr] sm:gap-10">
              <div>
                <p className="text-sm text-muted">{date(st.date)}</p>
                <span className="mt-2 inline-block rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">{l(st.tag)}</span>
              </div>
              <div>
                <h3 className="font-display text-2xl font-semibold">{l(st.title)}</h3>
                <p className="mt-2 max-w-2xl leading-relaxed text-muted">{l(st.body)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      )}

      {/* 06 Campaigns */}
      {m.campaigns && !!campaigns?.length && (
        <section className="border-y border-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
            <Chapter n={n()} title={t('home.chapterCampaigns')} />
            <div className="grid gap-6 md:grid-cols-2">
              {[...campaigns].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a))).slice(0, 4).map((cp) => {
                const p = pct(cp.raised, cp.goal)
                const open = isOpen(cp)
                return (
                  <article key={cp.id} className="flex flex-col rounded-2xl border border-line p-7">
                    <h3 className="font-display text-2xl font-semibold">{cp.title}</h3>
                    <p className="mt-2 flex-1 leading-relaxed text-muted">{cp.description}</p>
                    <div className="mt-6 flex items-baseline justify-between">
                      <span className="font-display text-3xl font-semibold text-accent">{num(p)}%</span>
                      <span className="text-sm text-muted">{t('home.raisedOf', { raised: money(cp.raised), goal: money(cp.goal) })}</span>
                    </div>
                    <div className="mt-3"><Progress value={p} /></div>
                    {(() => {
                      const promised = (pledges ?? []).filter((x) => x.campaignId === cp.id && (x.status === 'pending' || x.status === 'partial')).reduce((sum, x) => sum + x.amount - x.paid, 0)
                      return promised > 0 ? <p className="mt-2 text-sm text-muted">{t('pledges.campaignPledged', { amount: money(promised) })}</p> : null
                    })()}
                    <div className="mt-6 flex items-center justify-between">
                      <span className="text-sm text-muted">{open ? t('home.daysLeft', { date: date(cp.endsAt) }) : t('appeals.ended')}</span>
                      {m.donations && open && (
                        <Link to={`${home}/donate?campaign=${cp.id}`} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand">
                          {t('home.support')}
                        </Link>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {/* 07 Two ways to join */}
      <section id="join" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <Chapter n={n()} title={t('home.chapterJoin')} />
        <div className="grid gap-6 md:grid-cols-2">
          {m.dues && (
            <div className="flex flex-col rounded-2xl bg-ink p-8 text-white">
              <p className="text-sm font-medium uppercase tracking-wider text-accent">{t('home.permanentTitle')}</p>
              <p className="mt-4 font-display text-5xl font-semibold">
                {money(c.monthlyDue)} <span className="text-xl font-normal text-white/60">{t('common.perMonth')}</span>
              </p>
              <p className="mt-4 leading-relaxed text-white/75">{t('home.permanentBody')}</p>
              <ul className="mt-6 flex-1 space-y-3">
                {t('home.permanentPoints').split('|').map((x) => (
                  <li key={x} className="flex gap-3"><Check size={20} className="shrink-0 text-accent" /> {x}</li>
                ))}
              </ul>
              <Link to={`${home}/donate?tab=join`} className="mt-8 rounded-full bg-accent px-6 py-3.5 text-center font-semibold text-white hover:brightness-95">
                {t('home.apply')}
              </Link>
            </div>
          )}
          {m.donations && (
            <div className="flex flex-col rounded-2xl border-2 border-ink bg-white p-8">
              <p className="text-sm font-medium uppercase tracking-wider text-accent">{t('home.supporterTitle')}</p>
              <p className="mt-4 font-display text-5xl font-semibold">{t('home.anyAmount')}</p>
              <p className="mt-4 leading-relaxed text-muted">{t('home.supporterBody')}</p>
              <ul className="mt-6 flex-1 space-y-3">
                {t('home.supporterPoints').split('|').map((x) => (
                  <li key={x} className="flex gap-3"><Check size={20} className="shrink-0 text-brand" /> {x}</li>
                ))}
              </ul>
              <Link to={`${home}/donate`} className="mt-8 rounded-full bg-ink px-6 py-3.5 text-center font-semibold text-white hover:bg-brand">
                {t('home.giveOnce')}
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 08 Notices and 09 committee */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-16 px-4 py-20 sm:py-28 lg:grid-cols-[1.3fr_1fr]">
          {m.notices && (
            <div>
              <Chapter n={n()} title={t('home.chapterNotices')} />
              <ul className="divide-y divide-line">
                {notices?.slice(0, 4).map((x) => (
                  <li key={x.id} className="py-5 first:pt-0">
                    <p className="flex items-center gap-2 text-sm text-muted">
                      {x.pinned && <Pin size={14} className="text-accent" />} {date(x.date)}
                    </p>
                    <h3 className="mt-1 text-lg font-semibold">{x.title}</h3>
                    <p className="mt-1 text-muted">{x.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <Chapter n={n()} title={t('home.chapterTeam')} />
            <ul className="space-y-4">
              {k.committee.map((p) => (
                <li key={p.name} className="flex items-center gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-soft font-display font-semibold text-brand">
                    {p.name.split(' ').filter((w) => !w.endsWith('.')).map((w) => w[0]).slice(0, 2).join('')}
                  </span>
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="text-sm text-muted">{l(p.role)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 10 FAQ */}
      {k.faqs.length > 0 && (
      <section className="mx-auto max-w-3xl px-4 py-20 sm:py-28">
        <Chapter n={n()} title={t('home.chapterFaq')} />
        <div className="divide-y divide-line border-y border-line">
          {k.faqs.map((f) => (
            <details key={f.q.en} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                {l(f.q)}
                <span className="text-2xl text-accent transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 leading-relaxed text-muted">{l(f.a)}</p>
            </details>
          ))}
        </div>
      </section>
      )}

      {/* Closing call to action */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-accent px-8 py-14 text-white sm:px-14">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full border-[28px] border-white/10" aria-hidden />
          <h2 className="max-w-2xl font-display text-4xl font-semibold leading-tight">{t('home.ctaTitle')}</h2>
          <p className="mt-4 max-w-xl text-lg text-white/85">{t('home.ctaBody')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={`${home}/donate?tab=join`} className="rounded-full bg-white px-6 py-3.5 font-semibold text-accent">{t('home.becomeMember')}</Link>
            <Link to={`${home}/donate`} className="rounded-full border-2 border-white px-6 py-3 font-semibold">{t('home.giveOnce')}</Link>
            <a href={`tel:${c.contact.phones[0]?.number}`} className="inline-flex items-center gap-2 px-2 py-3 font-semibold">
              <Phone size={18} /> {c.contact.phones[0]?.number}
            </a>
          </div>
        </div>
      </section>
    </>
  )
}
