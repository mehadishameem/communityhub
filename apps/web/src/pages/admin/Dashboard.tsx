import { Link } from 'react-router'
import { useMethodLabel } from '../../components/MethodSelect'
import { useTranslation } from 'react-i18next'
import { CreditCard, Gift, Megaphone, Receipt, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useCommunity, useMembers, usePayments, useSlug, useSummary, useYears, allTime } from '../../api/hooks'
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
  const [chartYear, setChartYear] = useState(CURRENT_YEAR)
  const chart = useSummary(chartYear)
  const pending = usePayments({ status: 'submitted' })
  const { data: members } = useMembers()
  const a = `/c/${slug}/admin`
  if (!s || !community) return <Loading variant="stats" label={t('common.loading')} />
  const name = (id: string) => members?.find((m) => m.id === id)?.name ?? ''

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
        <p className="text-sm text-muted">{t('dash.overview', { year: CURRENT_YEAR })}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('home.collected')} value={money(allTime(s).collected + allTime(s).donations)} hint={t('home.sinceStart')} />
        <Stat label={t('home.spent')} value={money(allTime(s).spent)} hint={t('home.sinceStart')} />
        <Stat label={t('home.balance')} value={money(allTime(s).balance)} tone={allTime(s).balance >= 0 ? 'good' : 'bad'} />
        <Stat label={t('common.due')} value={money(s.outstanding)} tone="bad" hint={`${t('dash.paymentRate')}: ${num(pct(s.membersPaid, s.permanentMembers))}%`} />
      </div>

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
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t('dash.monthly')}</h2>
            <Select aria-label={t('common.year')} className="w-28" value={chartYear} onChange={(e) => setChartYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
            </Select>
          </div>
          {chart.data ? <MonthlyChart data={chart.data.monthly} /> : <Loading variant="card" />}
        </Card>
        <div className="space-y-6">
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{t('dash.pending')}</h2>
              <Link to={`${a}/approvals`} className="text-sm text-brand hover:underline">→</Link>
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
