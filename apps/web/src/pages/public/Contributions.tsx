import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { useCommunity, useDues, useMembers } from '../../api/hooks'
import { CURRENT_MONTH, CURRENT_YEAR } from '../../mocks/data'
import { Badge, Card, Empty, Input, Loading, Progress, SectionTitle, Select } from '../../components/ui'
import { money, monthName, num, pct } from '../../lib/format'
import { useSession } from '../../lib/session'

export default function Contributions() {
  const { t } = useTranslation()
  const { data: community } = useCommunity()
  const { session } = useSession()
  const [month, setMonth] = useState(CURRENT_MONTH)
  const [year, setYear] = useState(CURRENT_YEAR)
  const [q, setQ] = useState('')
  const dues = useDues({ year, month })
  const members = useMembers()

  const rows = useMemo(() => {
    if (!dues.data || !members.data) return []
    return dues.data
      .map((d) => ({ due: d, member: members.data.find((m) => m.id === d.memberId)! }))
      .filter((r) => r.member && r.member.name.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (a.due.status === b.due.status ? a.member.name.localeCompare(b.member.name) : a.due.status === 'due' ? -1 : 1))
  }, [dues.data, members.data, q])

  if (community?.visibility.contributions === 'members' && !session) {
    return <div className="mx-auto max-w-3xl px-4 py-12"><Empty>{t('settings.membersOnly')}</Empty></div>
  }

  const paid = dues.data?.filter((d) => d.status === 'paid').length ?? 0
  const total = dues.data?.length ?? 0

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <SectionTitle title={t('contributions.title')} subtitle={t('contributions.subtitle')} />
      <Card className="mb-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select aria-label={t('common.month')} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i + 1)}</option>)}
          </Select>
          <Select aria-label={t('common.year')} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[CURRENT_YEAR, CURRENT_YEAR - 1].map((y) => <option key={y} value={y}>{num(y).replace(/,/g, '')}</option>)}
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
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder={t('contributions.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Card>

      {dues.isLoading || members.isLoading ? (
        <Loading label={t('common.loading')} />
      ) : rows.length === 0 ? (
        <Empty>{t('common.none')}</Empty>
      ) : (
        <Card className="divide-y divide-slate-100 p-0">
          {rows.map(({ due, member }) => (
            <div key={due.id} className="flex items-center gap-3 px-5 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
                {member.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{member.name}</p>
                <p className="text-xs text-slate-500">{member.village}</p>
              </div>
              <span className="text-sm tabular-nums text-slate-600">{money(due.amount)}</span>
              <Badge tone={due.status === 'paid' ? 'green' : due.status === 'due' ? 'red' : 'slate'}>{t(`common.${due.status}`)}</Badge>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
