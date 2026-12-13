import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Search, ShieldCheck, ShieldAlert } from 'lucide-react'
import { api } from '../../api/client'
import { useFunds, useSlug } from '../../api/hooks'
import { useSession } from '../../lib/session'
import { Badge, Button, Card, Empty, Input, Loading, SectionTitle, Select } from '../../components/ui'
import { money } from '../../lib/format'
import { cn } from '../../lib/cn'
import { useMethodLabel } from '../../components/MethodSelect'

interface ActivityItem {
  id: string
  at: string
  action: string
  group: string
  actor: { userId?: string; name?: string; role?: string } | null
  entity: { type: string; id?: string; label?: string } | null
  changes: { field: string; before: unknown; after: unknown }[]
  reason?: string
  meta?: Record<string, unknown>
}

/** Fields worth showing in the list, in this order. Everything else stays in the full record. */
const FIELDS = ['amount', 'status', 'method', 'txnRef', 'paidAt', 'date', 'fund', 'title', 'category', 'description', 'donorName', 'note', 'reverseReason', 'name', 'phone', 'type', 'monthlyDue', 'duesFrom', 'duesFund', 'pinned', 'body']
const MONEY = new Set(['amount', 'monthlyDue'])

const when = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

/**
 * Who changed what, and when. Every money change (and every other change) is written to a
 * permanent log by the server with the time, the person and their role, old and new values,
 * and any reason. Treasurers see the money part only.
 */
export default function History() {
  const { t, i18n } = useTranslation()
  const slug = useSlug()
  const { session } = useSession()
  const { data: funds } = useFunds()
  const methodLabel = useMethodLabel()
  const moneyOnly = session?.role === 'treasurer'
  const [group, setGroup] = useState<string>(moneyOnly ? 'money' : '')
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')

  const list = useInfiniteQuery({
    queryKey: [slug, 'activity', group, search],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ page: String(pageParam), limit: '30', ...(group ? { group } : {}), ...(search ? { q: search } : {}) })
      return api<{ items: ActivityItem[]; page: number; limit: number; total: number }>(`/communities/${slug}/activity?${qs}`)
    },
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  })
  const integrity = useQuery({
    queryKey: [slug, 'activity-integrity'],
    queryFn: () => api<{ ok: boolean; checked: number }>(`/communities/${slug}/activity/integrity`),
    enabled: !moneyOnly,
  })

  const fundName = (id: unknown) => funds?.find((f) => f.id === id)?.name ?? String(id)
  const show = (field: string, v: unknown): string => {
    if (v === undefined || v === null || v === '') return '—'
    if (MONEY.has(field) && typeof v === 'number') return money(v)
    if (field === 'status' && typeof v === 'string') return t(`common.${v}`, { defaultValue: v })
    if (field === 'method' && typeof v === 'string') return methodLabel(v)
    if ((field === 'fund' || field === 'duesFund') && typeof v === 'string') return fundName(v)
    if (field === 'category' && typeof v === 'string') return t(`expenseCats.${v}`, { defaultValue: v })
    if (typeof v === 'boolean') return v ? '✓' : '✗'
    return String(v).slice(0, 120)
  }

  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  const groups = moneyOnly ? ['money'] : ['', 'money', 'members', 'settings', 'content', 'team', 'logins']

  return (
    <>
      <SectionTitle title={t('history.title')} subtitle={t('history.subtitle')} />
      {integrity.data && (
        <p className={cn('mb-4 flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm', integrity.data.ok ? 'bg-brand-soft text-brand-ink' : 'bg-accent-soft text-accent')}>
          {integrity.data.ok ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
          {integrity.data.ok ? t('history.intact', { count: integrity.data.checked }) : t('history.broken')}
        </p>
      )}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        {groups.length > 1 && (
          <Select aria-label={t('history.show')} className="sm:w-56" value={group} onChange={(e) => setGroup(e.target.value)}>
            {groups.map((g) => <option key={g} value={g}>{t(`history.groups.${g || 'all'}`)}</option>)}
          </Select>
        )}
        <form className="relative flex-1 sm:max-w-sm" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()) }}>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted/70" />
          <Input className="pl-9" type="search" placeholder={t('history.search')} value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setSearch(q.trim())} />
        </form>
      </div>

      {list.isLoading ? (
        <Loading />
      ) : !items.length ? (
        <Empty>{t('common.none')}</Empty>
      ) : (
        <Card className="divide-y divide-line/70 p-0">
          {items.map((a) => {
            const rows = a.changes
              .filter((c) => FIELDS.includes(c.field))
              .filter((c) => c.before !== undefined || c.after !== undefined)
              .sort((x, y) => FIELDS.indexOf(x.field) - FIELDS.indexOf(y.field))
              .slice(0, 6)
            const months = Array.isArray(a.meta?.months) ? (a.meta!.months as string[]) : []
            return (
              <div key={a.id} className="px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="font-medium">
                    {t(`history.actions.${a.action}`, { defaultValue: a.action })}
                    {a.entity?.label && <span className="font-normal text-muted"> · {a.entity.label}</span>}
                  </p>
                  <time className="text-xs tabular-nums text-muted" dateTime={a.at}>{when(a.at, i18n.language)}</time>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {t('history.by', { name: a.actor?.name ?? t('history.system') })}
                  {a.actor?.role && <> <Badge tone="slate">{t(`team.roles.${a.actor.role}`, { defaultValue: a.actor.role })}</Badge></>}
                </p>
                {months.length > 0 && <p className="mt-1 text-xs text-muted">{t('history.months')}: {months.join(', ')}</p>}
                {rows.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs">
                    {rows.map((c) => (
                      <li key={c.field} className="flex flex-wrap gap-x-1.5">
                        <span className="text-muted">{t(`history.fields.${c.field}`, { defaultValue: c.field })}:</span>
                        {c.before !== undefined && <span className="text-muted line-through">{show(c.field, c.before)}</span>}
                        {c.before !== undefined && <span className="text-muted">→</span>}
                        <span className="font-medium">{show(c.field, c.after)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {a.reason && <p className="mt-1.5 text-xs text-accent">{t('ledger.reason')}: {a.reason}</p>}
              </div>
            )
          })}
        </Card>
      )}
      {list.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{t('history.more')}</Button>
        </div>
      )}
    </>
  )
}
