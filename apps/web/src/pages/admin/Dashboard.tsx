import { Link } from 'react-router'
import { useMethodLabel } from '../../components/MethodSelect'
import { useTranslation } from 'react-i18next'
import { CreditCard, Gift, Megaphone, Receipt, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useCommunity, useMembers, usePayments, useSlug, useSummary, useYears, useFunds, allTime } from '../../api/hooks'
import { CURRENT_YEAR } from '../../mocks/data'
import { useSession, can } from '../../lib/session'
import { Card, Loading, Select, Stat } from '../../components/ui'
import { MonthlyChart } from '../../components/MonthlyChart'
import { date, money, num, pct, yearStr } from '../../lib/format'

export default function Dashboard() {
  const { t } = useTranslation()
  const slug = useSlug()
  const { session } = useSession()
  const { data: community } = useCommunity()
  const { data: s } = useSummary(CURRENT_YEAR)
  const years = useYears()
  const methodLabel = useMethodLabel()
  const [year, setYear] = useState(CURRENT_YEAR)
  const chart = useSummary(year)
  const funds = useFunds()
  const pending = usePayments({ status: 'submitted' })
  const { data: members } = useMembers()
  const a = `/c/${slug}/admin`
  if (!s || !community) return <Loading variant="stats" label={t('common.loading')} />
  const name = (id: string) => members?.find((m) => m.id === id)?.name ?? ''
  const all = { ...allTime(s), outstanding: s.allTime?.outstanding }
  const y = chart.data
  const net = y ? y.collected + y.donations - y.spent : 0

  const actions = [
    { to: `${a}/dues`, label: t('dash.recordPayment'), icon: CreditCard, ok: can(session, 'payments.record') && community.modules.dues },
    { to: `${a}/gifts?new=1`, label: t('dash.recordGift'), icon: Gift, ok: can(session, 'payments.record') && community.modules.donations },
    { to: `${a}/expenses?new=1`, label: t('dash.addExpense'), icon: Receipt, ok: can(session, 'expenses.create') && community.modules.expenses },
    { to: `${a}/members?new=1`, label: t('dash.addMember'), icon: UserPlus, ok: can(session, 'members.manage') },
    { to: `${a}/notices?new=1`, label: t('dash.postNotice'), icon: Megaphone, ok: can(session, 'members.manage') && community.modules.notices },
  ].filter((x) => x.ok)

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">{t('dash.hello', { name: session?.name })}</h1>
      </div>

      {/* Since the start: every year added up */}
      <section aria-label={t('dash.allTimeTitle')}>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t('dash.allTimeTitle')}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t('dash.income')} value={money(all.collected + all.donations)} hint={t('dash.incomeHint', { dues: money(all.collected), gifts: money(all.donations) })} />
          <Stat label={t('home.spent')} value={money(all.spent)} />
          <Stat label={t('home.balance')} value={money(all.balance)} tone={all.balance >= 0 ? 'good' : 'bad'} />
          <Stat label={t('dash.unpaidAll')} value={money(all.outstanding ?? s.outstanding)} tone="bad" />
        </div>
      </section>

      {/* One year at a time (the chart below follows the same year) */}
      <section aria-label={t('dash.yearTitle', { year: yearStr(year) })} className="mt-6">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t('dash.yearTitle', { year: yearStr(year) })}</h2>
          <Select aria-label={t('common.year')} className="w-28 py-1.5 text-sm" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
          </Select>
        </div>
        {y ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t('dash.income')} value={money(y.collected + y.donations)} hint={t('dash.incomeHint', { dues: money(y.collected), gifts: money(y.donations) })} />
            <Stat label={t('home.spent')} value={money(y.spent)} />
            <Stat label={net >= 0 ? t('dash.yearSurplus') : t('dash.yearDeficit')} value={money(Math.abs(net))} tone={net >= 0 ? 'good' : 'bad'} />
            <Stat label={t('dash.unpaidYear', { year: yearStr(year) })} value={money(y.outstanding)} tone="bad" hint={`${t('dash.paymentRate')}: ${num(pct(y.membersPaid, y.permanentMembers))}%`} />
          </div>
        ) : (
          <Loading variant="stats" />
        )}
      </section>

      {s.pledgedOutstanding > 0 && community.modules.donations && (
        <Link to={`${a}/gifts?view=pledges`} className="mt-3 flex items-center justify-between rounded-xl border border-accent/30 bg-accent-soft px-5 py-3 text-sm">
          <span>{t('pledges.totalPending')}</span>
          <span className="font-display text-lg font-semibold text-accent">{money(s.pledgedOutstanding)} →</span>
        </Link>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {actions.map((x) => (
          <Link key={x.to} to={x.to} className="flex items-center gap-3 rounded-xl bg-white p-4 text-sm font-medium ring-1 ring-line hover:ring-brand">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand"><x.icon size={18} /></span>
            {x.label}
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">{t('dash.monthly')} · {yearStr(year)}</h2>
          {chart.data ? <MonthlyChart data={chart.data.monthly} /> : <Loading variant="card" />}
        </Card>
        <div className="space-y-6">
          {community.modules.funds && (funds.data?.length ?? 0) > 1 && (
            <Card>
              <h2 className="mb-3 font-semibold">{t('transparency.funds')}</h2>
              <ul className="space-y-2.5">
                {funds.data!.map((f) => (
                  <li key={f.id} className="flex justify-between gap-3 text-sm">
                    <span>{f.name}</span>
                    <span className={`font-semibold tabular-nums ${f.balance < 0 ? 'text-accent' : ''}`}>{money(f.balance)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{t('dash.pending')}</h2>
              <Link to={`${a}/approvals`} aria-label={t('dash.pending')} className="-m-2 rounded-full p-2 text-sm text-brand hover:bg-brand-soft">→</Link>
            </div>
            {pending.data?.length ? (
              <ul className="space-y-3">
                {pending.data.map((p) => (
                  <li key={p.id} className="flex justify-between text-sm">
                    <span>{name(p.memberId)}<span className="block text-xs text-muted">{date(p.paidAt)} · {methodLabel(p.method)}</span></span>
                    <span className="font-semibold tabular-nums">{money(p.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t('dash.noPending')}</p>
            )}
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">{t('dash.outstanding')}</h2>
            <ul className="space-y-2.5">
              {s.topOutstanding.map((r) => (
                <li key={r.memberId} className="flex justify-between text-sm">
                  <span>{r.name}</span>
                  <span className="font-semibold tabular-nums text-accent">{money(r.total)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}
