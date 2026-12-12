import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, FileText } from 'lucide-react'
import { allTime, useCommunity, useExpenses, useFunds, useSlug, useSummary, useYears } from '../../api/hooks'
import { apiUrl } from '../../api/client'
import { CURRENT_YEAR } from '../../mocks/data'
import { Badge, Card, Empty, Loading, SectionTitle, Select, Stat } from '../../components/ui'
import { MonthlyChart } from '../../components/MonthlyChart'
import { date, money, yearStr } from '../../lib/format'
import { cn } from '../../lib/cn'
import { useSession } from '../../lib/session'

export default function Finances({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation()
  const { data: community } = useCommunity()
  const slug = useSlug()
  const { session } = useSession()
  const { data: s } = useSummary(CURRENT_YEAR)
  const expenses = useExpenses()
  const funds = useFunds()
  const years = useYears()
  const [chartYear, setChartYear] = useState(CURRENT_YEAR)
  const chart = useSummary(chartYear)
  const [open, setOpen] = useState<string | null>(null)
  const fundName = (key?: string) => funds.data?.find((f) => f.id === key)?.name

  if (community?.visibility.finances === 'members' && !session) {
    return <div className="mx-auto max-w-3xl px-4 py-12"><Empty>{t('settings.membersOnly')}</Empty></div>
  }

  return (
    <div className={embedded ? '' : 'mx-auto max-w-5xl px-4 py-10'}>
      <SectionTitle title={t('transparency.title')} subtitle={t('transparency.subtitle')} />
      {s ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={`${t('transparency.income')} (${t('home.sinceStart')})`} value={money(allTime(s).collected + allTime(s).donations)} hint={`${t('transparency.monthlyDues')} ${money(allTime(s).collected)} · ${t('transparency.oneTime')} ${money(allTime(s).donations)}`} />
          <Stat label={`${t('home.spent')} (${t('home.sinceStart')})`} value={money(allTime(s).spent)} />
          <Stat label={t('home.balance')} value={money(allTime(s).balance)} tone={allTime(s).balance >= 0 ? 'good' : 'bad'} />
          <Stat label={t('common.due')} value={money(s.outstanding)} tone="bad" />
        </div>
      ) : (
        <Loading variant="stats" />
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t('dash.monthly')}</h2>
            <Select aria-label={t('common.year')} className="w-32" value={chartYear} onChange={(e) => setChartYear(Number(e.target.value))}>
              {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
            </Select>
          </div>
          {chart.data ? (
            <>
              <MonthlyChart data={chart.data.monthly} />
              <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                <span>{t('transparency.yearIn', { year: yearStr(chartYear) })}: <strong className="text-ink">{money(chart.data.collected + chart.data.donations)}</strong></span>
                <span>{t('transparency.yearOut')}: <strong className="text-ink">{money(chart.data.spent)}</strong></span>
              </p>
            </>
          ) : (
            <div className="h-56 animate-pulse rounded-xl bg-paper-2" />
          )}
        </Card>
        {community?.modules.funds && (
          <Card>
            <h2 className="mb-3 font-semibold">{t('transparency.funds')}</h2>
            <ul className="space-y-3">
              {funds.data?.map((f) => (
                <li key={f.id} className="flex items-center justify-between text-sm">
                  <span className="text-muted">{f.name}</span>
                  <span className="font-semibold tabular-nums">{money(f.balance)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">{t('transparency.expenseList')}</h2>
      {expenses.isLoading ? (
        <Loading />
      ) : (
        <Card className="divide-y divide-line/70 p-0">
          {expenses.data?.map((e) => (
            <div key={e.id} className="px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  {e.description ? (
                    <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id} className="flex items-start gap-1 text-left font-medium hover:text-brand">
                      <span>{e.title}</span>
                      <ChevronDown size={16} className={cn('mt-1 shrink-0 text-muted transition-transform', open === e.id && 'rotate-180')} />
                    </button>
                  ) : (
                    <p className="font-medium">{e.title}</p>
                  )}
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                    <span>{date(e.date)}</span>
                    <Badge>{t(`expenseCats.${e.category}`, { defaultValue: e.category })}</Badge>
                    {fundName(e.fund) && <span>{fundName(e.fund)}</span>}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold tabular-nums">{money(e.amount)}</p>
                  {e.hasReceipt && (
                    <a href={apiUrl(`/communities/${slug}/expenses/${e.id}/receipt`)} target="_blank" rel="noopener" className="mt-1 inline-flex items-center gap-1 text-sm text-brand hover:underline" title={e.receiptName}>
                      <FileText size={14} /> {t('transparency.viewReceipt')}
                    </a>
                  )}
                </div>
              </div>
              {e.description && open === e.id && (
                <p className="mt-3 whitespace-pre-line rounded-xl bg-paper px-4 py-3 text-sm leading-relaxed text-ink/80">{e.description}</p>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
