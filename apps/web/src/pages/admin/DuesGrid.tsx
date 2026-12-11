import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import type { Member } from '../../api/types'
import { useDues, useMembers } from '../../api/hooks'
import { CURRENT_YEAR } from '../../mocks/data'
import { useSession } from '../../lib/session'
import { useToast } from '../../lib/useToast'
import { Card, Input, Loading, SectionTitle, Toast } from '../../components/ui'
import { PaymentModal } from '../../components/PaymentModal'
import { money, monthName } from '../../lib/format'
import { cn } from '../../lib/cn'

export default function DuesGrid() {
  const { t } = useTranslation()
  const { session } = useSession()
  const dues = useDues({ year: CURRENT_YEAR })
  const members = useMembers()
  const [q, setQ] = useState('')
  const [target, setTarget] = useState<{ member: Member; preselect?: string[] } | null>(null)
  const toast = useToast()

  const rows = useMemo(
    () =>
      (members.data ?? [])
        .filter((m) => m.status === 'active' && m.name.toLowerCase().includes(q.toLowerCase()))
        .map((m) => {
          const list = (dues.data ?? []).filter((d) => d.memberId === m.id).sort((a, b) => a.month - b.month)
          return { member: m, list, owe: list.filter((d) => d.status === 'due').reduce((s, d) => s + d.amount, 0) }
        }),
    [members.data, dues.data, q],
  )

  if (dues.isLoading || members.isLoading) return <Loading label={t('common.loading')} />
  const unpaidOf = (m: Member) => (dues.data ?? []).filter((d) => d.memberId === m.id && d.status === 'due')

  return (
    <>
      <SectionTitle title={`${t('duesPage.title')} · ${CURRENT_YEAR}`} subtitle={t('duesPage.subtitle')} />
      <div className="relative mb-4 max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <Input className="pl-9" placeholder={t('contributions.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {/* Desktop: full member × month grid */}
      <Card className="hidden overflow-x-auto p-0 md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="sticky left-0 bg-white px-4 py-3 font-medium">{t('common.name')}</th>
              {Array.from({ length: 12 }, (_, i) => <th key={i} className="px-1 py-3 text-center font-medium">{monthName(i + 1, 'short')}</th>)}
              <th className="px-4 py-3 text-right font-medium">{t('common.due')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ member, list, owe }) => (
              <tr key={member.id} className="border-b border-slate-100 last:border-0">
                <td className="sticky left-0 bg-white px-4 py-2 font-medium whitespace-nowrap">{member.name}</td>
                {list.map((d) => (
                  <td key={d.id} className="px-1 py-2 text-center">
                    <button
                      disabled={d.status !== 'due'}
                      onClick={() => setTarget({ member, preselect: [d.id] })}
                      aria-label={`${member.name} ${monthName(d.month)} ${t(`common.${d.status}`)}`}
                      className={cn(
                        'h-7 w-7 rounded-lg text-[10px] font-semibold',
                        d.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600 hover:ring-2 hover:ring-rose-300',
                      )}
                    >
                      {d.status === 'paid' ? '✓' : '+'}
                    </button>
                  </td>
                ))}
                <td className={cn('px-4 py-2 text-right tabular-nums', owe ? 'font-semibold text-rose-600' : 'text-slate-400')}>{money(owe)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Mobile: one card per member */}
      <div className="space-y-3 md:hidden">
        {rows.map(({ member, list, owe }) => (
          <Card key={member.id} className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-medium">{member.name}</p>
              <span className={cn('text-sm tabular-nums', owe ? 'font-semibold text-rose-600' : 'text-emerald-700')}>{owe ? money(owe) : '✓'}</span>
            </div>
            <div className="grid grid-cols-12 gap-1">
              {list.map((d) => (
                <span key={d.id} title={monthName(d.month)} className={cn('h-2 rounded-full', d.status === 'paid' ? 'bg-emerald-400' : 'bg-rose-300')} />
              ))}
            </div>
            {owe > 0 && (
              <button onClick={() => setTarget({ member })} className="mt-3 w-full rounded-xl bg-brand-soft py-2 text-sm font-medium text-brand-ink">
                {t('dash.recordPayment')}
              </button>
            )}
          </Card>
        ))}
      </div>

      {target && (
        <PaymentModal
          open
          onClose={() => setTarget(null)}
          onDone={() => { setTarget(null); toast.show(t('duesPage.recorded')) }}
          member={target.member}
          dues={unpaidOf(target.member)}
          preselect={target.preselect}
          recordedBy={session?.name ?? ''}
        />
      )}
      <Toast message={toast.message} />
    </>
  )
}
