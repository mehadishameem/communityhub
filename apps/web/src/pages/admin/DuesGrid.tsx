import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import type { Due, Member } from '../../api/types'
import { useCommunity, useDues, useMembers, usePayments, useYears } from '../../api/hooks'
import { CURRENT_YEAR } from '../../mocks/data'
import { useSession } from '../../lib/session'
import { useToast } from '../../lib/useToast'
import { Card, Input, Loading, SectionTitle, Select, Toast } from '../../components/ui'
import { PaymentModal } from '../../components/PaymentModal'
import { MemberLedger } from '../../components/MemberLedger'
import { money, monthName, yearStr } from '../../lib/format'
import { cn } from '../../lib/cn'

const order = (a: Due, b: Due) => a.year - b.year || a.month - b.month

export default function DuesGrid() {
  const { t } = useTranslation()
  const { session } = useSession()
  const { data: community } = useCommunity()
  const years = useYears()
  const [year, setYear] = useState(CURRENT_YEAR)
  const dues = useDues({ year })
  // Everything still owed, from every year: last year's unpaid months stay owed until paid or waived.
  const owed = useDues({ status: 'due' })
  const waiting = usePayments({ status: 'submitted' })
  const members = useMembers()
  const [q, setQ] = useState('')
  const [target, setTarget] = useState<{ member: Member; dues: Due[]; preselect?: string[] } | null>(null)
  const [ledger, setLedger] = useState<Member | null>(null)
  const toast = useToast()

  // Years to choose from: years with money, and every year since dues started.
  const yearList = useMemo(() => {
    const start = Number((community?.duesFrom || '').slice(0, 4)) || CURRENT_YEAR
    const set = new Set([...years, ...Array.from({ length: Math.max(0, CURRENT_YEAR - start + 1) }, (_, i) => start + i)])
    return [...set].filter((y) => y <= CURRENT_YEAR + 1).sort((a, b) => b - a)
  }, [years, community?.duesFrom])

  const held = useMemo(() => new Set(waiting.data?.flatMap((p) => p.dueIds)), [waiting.data])
  const rows = useMemo(() => {
    const unpaid = (owed.data ?? []).filter((d) => !held.has(d.id))
    const inYear = dues.data ?? []
    return (members.data ?? [])
      .filter((m) => m.type === 'permanent' || inYear.some((d) => d.memberId === m.id) || unpaid.some((d) => d.memberId === m.id))
      .filter((m) => m.status === 'active' || inYear.some((d) => d.memberId === m.id) || unpaid.some((d) => d.memberId === m.id))
      .filter((m) => m.name.toLowerCase().includes(q.toLowerCase()) || m.memberNo.toLowerCase().includes(q.toLowerCase()))
      .map((m) => {
        const months = new Map(inYear.filter((d) => d.memberId === m.id).map((d) => [d.month, d]))
        const mine = unpaid.filter((d) => d.memberId === m.id).sort(order)
        const owe = mine.reduce((s, d) => s + d.amount, 0)
        const earlier = mine.filter((d) => d.year < year).reduce((s, d) => s + d.amount, 0)
        return { member: m, months, unpaid: mine, owe, earlier }
      })
  }, [members.data, dues.data, owed.data, held, q, year])

  if (dues.isLoading || members.isLoading || owed.isLoading) return <Loading label={t('common.loading')} />
  const totalOwed = rows.reduce((s, r) => s + r.owe, 0)

  const cell = (member: Member, d: Due | undefined, unpaid: Due[]) => {
    if (!d) return <span className="inline-block h-7 w-7 rounded-lg bg-paper text-[10px] leading-7 text-muted/40" title={t('ledger.noDue')}>·</span>
    const isWaiting = held.has(d.id)
    return (
      <button
        onClick={() => (d.status === 'due' && !isWaiting ? setTarget({ member, dues: unpaid, preselect: [d.id] }) : setLedger(member))}
        aria-label={`${member.name} ${monthName(d.month)} ${isWaiting ? t('common.submitted') : t(`common.${d.status}`)}`}
        title={d.note || undefined}
        className={cn(
          'h-7 w-7 rounded-lg text-[10px] font-semibold',
          d.status === 'paid' && 'bg-brand-soft text-brand',
          d.status === 'waived' && 'bg-paper-2 text-muted',
          d.status === 'due' && (isWaiting ? 'bg-amber-50 text-amber-800' : 'bg-accent-soft text-accent hover:ring-2 hover:ring-accent/30'),
        )}
      >
        {d.status === 'paid' ? '✓' : d.status === 'waived' ? '–' : isWaiting ? '…' : '+'}
      </button>
    )
  }

  return (
    <>
      <SectionTitle
        title={`${t('duesPage.title')} · ${yearStr(year)}`}
        subtitle={`${t('duesPage.subtitle')}${totalOwed ? ` ${t('ledger.owesAll')}: ${money(totalOwed)}` : ''}`}
        action={
          <Select aria-label={t('ledger.yearOf')} className="w-28" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {yearList.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
          </Select>
        }
      />
      <div className="relative mb-4 max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted/70" />
        <Input className="pl-9" placeholder={t('contributions.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {/* Desktop: member × month grid, one column per month */}
      <Card className="hidden overflow-x-auto p-0 md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="sticky left-0 bg-white px-4 py-3 font-medium">{t('common.name')}</th>
              {Array.from({ length: 12 }, (_, i) => <th key={i} className="px-1 py-3 text-center font-medium">{monthName(i + 1, 'short')}</th>)}
              <th className="px-4 py-3 text-right font-medium">{t('common.due')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ member, months, unpaid, owe, earlier }) => (
              <tr key={member.id} className="border-b border-line/60 last:border-0">
                <td className="sticky left-0 bg-white px-4 py-2 whitespace-nowrap">
                  <button className="font-medium hover:underline" onClick={() => setLedger(member)} aria-label={t('ledger.open', { name: member.name })}>{member.name}</button>
                  {member.status !== 'active' && <span className="ml-1 text-xs text-muted">({t(`members.${member.status}`)})</span>}
                </td>
                {Array.from({ length: 12 }, (_, i) => <td key={i} className="px-1 py-2 text-center">{cell(member, months.get(i + 1), unpaid)}</td>)}
                <td className={cn('px-4 py-2 text-right tabular-nums', owe ? 'font-semibold text-accent' : 'text-muted/70')}>
                  {money(owe)}
                  {earlier > 0 && <span className="block text-[10px] font-normal">{money(earlier)} {t('ledger.arrearsShort')}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Mobile: one card per member */}
      <div className="space-y-3 md:hidden">
        {rows.map(({ member, months, unpaid, owe, earlier }) => (
          <Card key={member.id} className="p-4">
            <button className="-mx-1 mb-2 flex w-[calc(100%+0.5rem)] items-center justify-between rounded-lg px-1 py-2 text-left active:bg-paper" onClick={() => setLedger(member)} aria-label={t('ledger.open', { name: member.name })}>
              <span className="font-medium">{member.name}</span>
              <span className={cn('text-sm tabular-nums', owe ? 'font-semibold text-accent' : 'text-brand')}>{owe ? money(owe) : '✓'}</span>
            </button>
            <div className="grid grid-cols-12 gap-1">
              {Array.from({ length: 12 }, (_, i) => {
                const d = months.get(i + 1)
                return (
                  <span
                    key={i}
                    title={monthName(i + 1)}
                    className={cn('h-2 rounded-full', !d ? 'bg-line/50' : d.status === 'paid' ? 'bg-brand' : d.status === 'waived' ? 'bg-muted/30' : held.has(d.id) ? 'bg-amber-300' : 'bg-accent/60')}
                  />
                )
              })}
            </div>
            {earlier > 0 && <p className="mt-2 text-xs text-accent">{t('ledger.arrears')}: {money(earlier)}</p>}
            {owe > 0 && (
              <button onClick={() => setTarget({ member, dues: unpaid })} className="mt-3 w-full rounded-xl bg-brand-soft py-2 text-sm font-medium text-brand-ink">
                {t('dash.recordPayment')}
              </button>
            )}
          </Card>
        ))}
      </div>

      {ledger && !target && (
        <MemberLedger
          member={ledger}
          onClose={() => setLedger(null)}
          onPay={(unpaid) => setTarget({ member: ledger, dues: unpaid })}
          onToast={toast.show}
        />
      )}
      {target && (
        <PaymentModal
          open
          onClose={() => setTarget(null)}
          onDone={() => { setTarget(null); toast.show(t('duesPage.recorded')) }}
          member={target.member}
          dues={target.dues}
          preselect={target.preselect}
          recordedBy={session?.name ?? ''}
        />
      )}
      <Toast message={toast.message} />
    </>
  )
}
