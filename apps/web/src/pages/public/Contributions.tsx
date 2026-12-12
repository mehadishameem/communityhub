import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { useCommunity, useDonations, useDues, useMembers, useYears } from '../../api/hooks'
import { CURRENT_MONTH, CURRENT_YEAR } from '../../mocks/data'
import { Badge, Card, Empty, Input, Loading, Progress, SectionTitle, Select } from '../../components/ui'
import { Tabs } from '../../components/Tabs'
import { PledgeList } from '../../components/PledgeList'
import { date, money, monthName, num, pct, yearStr } from '../../lib/format'
import { useSession } from '../../lib/session'

const initials = (name: string) => name.split(' ').map((p) => p[0]).slice(0, 2).join('')

function Monthly() {
  const { t } = useTranslation()
  const [month, setMonth] = useState(CURRENT_MONTH)
  const [year, setYear] = useState(CURRENT_YEAR)
  const [q, setQ] = useState('')
  const dues = useDues({ year, month })
  const members = useMembers()
  const years = useYears()

  const rows = useMemo(() => {
    if (!dues.data || !members.data) return []
    return dues.data
      .map((d) => ({ due: d, member: members.data.find((m) => m.id === d.memberId)! }))
      .filter((r) => r.member && r.member.name.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (a.due.status === b.due.status ? a.member.name.localeCompare(b.member.name) : a.due.status === 'due' ? -1 : 1))
  }, [dues.data, members.data, q])

  const paid = dues.data?.filter((d) => d.status === 'paid').length ?? 0
  const total = dues.data?.length ?? 0

  return (
    <>
      <Card className="mb-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select aria-label={t('common.month')} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i + 1)}</option>)}
          </Select>
          <Select aria-label={t('common.year')} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
          </Select>
        </div>
        {total > 0 && (
          <div>
            <div className="mb-2 flex justify-between text-sm">
              <span>{t('contributions.paidCount', { paid: num(paid), total: num(total) })}</span>
              <span className="font-semibold">{num(pct(paid, total))}%</span>
            </div>
            <Progress value={pct(paid, total)} />
          </div>
        )}
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted/70" />
          <Input className="pl-9" placeholder={t('contributions.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Card>

      {dues.isLoading || members.isLoading ? (
        <Loading label={t('common.loading')} />
      ) : rows.length === 0 ? (
        <Empty>{t('common.none')}</Empty>
      ) : (
        <Card className="divide-y divide-line/70 p-0">
          {rows.map(({ due, member }) => (
            <div key={due.id} className="flex items-center gap-3 px-5 py-3">
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper-2 sm:flex text-sm font-semibold text-muted">{initials(member.name)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{member.name}</p>
                <p className="text-xs text-muted">{member.village}</p>
              </div>
              <span className="text-sm tabular-nums text-muted">{money(due.amount)}</span>
              <Badge tone={due.status === 'paid' ? 'green' : due.status === 'due' ? 'red' : 'slate'}>{t(`common.${due.status}`)}</Badge>
            </div>
          ))}
        </Card>
      )}
    </>
  )
}

function OneTime() {
  const { t } = useTranslation()
  const { data, isLoading } = useDonations()
  const years = useYears()
  const [year, setYear] = useState<number | 'all'>('all')
  if (isLoading) return <Loading label={t('common.loading')} />
  const shown = (data ?? []).filter((d) => year === 'all' || d.date.startsWith(String(year))).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="block text-sm text-muted">{t('contributions.totalOneTime')} · {year === 'all' ? t('contributions.allYears') : yearStr(year)}</span>
          <span className="font-display text-2xl font-semibold text-brand">{money(shown.reduce((s, d) => s + d.amount, 0))}</span>
          <span className="ml-2 text-sm text-muted">({t('contributions.giftCount', { n: num(shown.length) })})</span>
        </div>
        <Select aria-label={t('common.year')} className="w-40" value={year} onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
          <option value="all">{t('contributions.allYears')}</option>
          {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
        </Select>
      </Card>
      {shown.length ? (
        <Card className="divide-y divide-line/70 p-0">
          {shown.map((d) => (
            <div key={d.id} className="flex items-center gap-3 px-5 py-3">
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft sm:flex text-sm font-semibold text-accent">
                {d.anonymous ? '?' : initials(d.donorName)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{d.anonymous ? t('common.anonymous') : d.donorName}</p>
                <p className="text-xs text-muted">{date(d.date)}</p>
              </div>
              <Badge tone={d.memberId ? 'green' : 'slate'}>{d.memberId ? t('contributions.member') : t('contributions.nonMember')}</Badge>
              <span className="w-24 text-right font-semibold tabular-nums">{money(d.amount)}</span>
            </div>
          ))}
        </Card>
      ) : (
        <Empty>{t('common.none')}</Empty>
      )}
    </>
  )
}

export default function Contributions() {
  const { t } = useTranslation()
  const { data: community } = useCommunity()
  const { session } = useSession()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as 'monthly' | 'once' | 'pledges') ?? (community?.modules.dues === false ? 'once' : 'monthly')

  if (community?.visibility.contributions === 'members' && !session) {
    return <div className="mx-auto max-w-3xl px-4 py-12"><Empty>{t('settings.membersOnly')}</Empty></div>
  }

  const items = [
    ...(community?.modules.dues ? [{ value: 'monthly' as const, label: t('contributions.monthlyTab') }] : []),
    ...(community?.modules.donations ? [{ value: 'once' as const, label: t('contributions.oneTimeTab') }, { value: 'pledges' as const, label: t('contributions.pledgesTab') }] : []),
  ]

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <SectionTitle title={t('contributions.title')} subtitle={t('contributions.subtitle')} />
      {items.length > 1 && (
        <div className="mb-6"><Tabs value={tab} onChange={(v) => setParams({ tab: v })} items={items} /></div>
      )}
      {tab === 'monthly' ? <Monthly /> : tab === 'pledges' ? <PledgeList /> : <OneTime />}
    </div>
  )
}
