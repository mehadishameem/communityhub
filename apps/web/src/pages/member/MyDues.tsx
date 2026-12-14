import { useState } from 'react'
import { useMethodLabel } from '../../components/MethodSelect'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Download } from 'lucide-react'
import { useDues, useMembers, usePayments, useSlug } from '../../api/hooks'
import { CURRENT_YEAR } from '../../mocks/data'
import { useSession } from '../../lib/session'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Empty, Loading, SectionTitle, Select, Toast } from '../../components/ui'
import { PaymentModal } from '../../components/PaymentModal'
import { date, money, monthName, yearStr } from '../../lib/format'

export default function MyDues() {
  const { t } = useTranslation()
  const { session } = useSession()
  const memberId = session?.memberId ?? ''
  const { data: members } = useMembers()
  const member = members?.find((m) => m.id === memberId)
  // Every year: months left unpaid last year are still owed this year.
  const dues = useDues({ memberId })
  const payments = usePayments({ memberId })
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState<number | null>(null)
  const methodLabel = useMethodLabel()
  const toast = useToast()
  const slug = useSlug()

  if (dues.isLoading || !member) return <Loading label={t('common.loading')} />
  if (member.type === 'supporter')
    return (
      <>
        <SectionTitle title={t('portal.title')} subtitle={`${member.name} · ${member.memberNo}`} />
        <Card className="bg-brand-soft text-brand-ink">{t('portal.supporterNote')}</Card>
      </>
    )

  const waitingIds = new Set(payments.data?.filter((p) => p.status === 'submitted').flatMap((p) => p.dueIds))
  const all = [...(dues.data ?? [])].sort((a, b) => a.year - b.year || a.month - b.month)
  const unpaid = all.filter((d) => d.status === 'due' && !waitingIds.has(d.id))
  const owe = unpaid.reduce((s, d) => s + d.amount, 0)
  const years = [...new Set(all.map((d) => d.year))].sort((a, b) => b - a)
  const shown = year ?? (years.includes(CURRENT_YEAR) ? CURRENT_YEAR : years[0] ?? CURRENT_YEAR)
  const label = (d: { month: number; year: number }) => (unpaid.some((u) => u.year !== CURRENT_YEAR) ? `${monthName(d.month, 'short')} ${yearStr(d.year)}` : monthName(d.month, 'short'))

  return (
    <>
      <SectionTitle title={t('portal.title')} subtitle={`${member.name} · ${member.memberNo}`} />

      <Card className={owe > 0 ? 'bg-gradient-to-br from-accent-soft to-white' : 'bg-gradient-to-br from-brand-soft to-white'}>
        {owe > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-muted">{t('portal.owe')}</p>
              <p className="text-3xl font-bold tabular-nums text-accent">{money(owe)}</p>
              <p className="mt-1 text-sm text-muted">{unpaid.map(label).join(', ')}</p>
            </div>
            <Button size="lg" onClick={() => setOpen(true)}>{t('portal.payNow')}</Button>
          </div>
        ) : (
          <p className="flex items-center gap-2 font-medium text-brand"><CheckCircle2 /> {t('portal.allClear')}</p>
        )}
      </Card>

      {years.length > 1 && (
        <div className="mt-6 flex justify-end">
          <Select aria-label={t('ledger.yearOf')} className="w-28" value={shown} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
          </Select>
        </div>
      )}
      <div className={`${years.length > 1 ? 'mt-3' : 'mt-6'} grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12`}>
        {Array.from({ length: 12 }, (_, i) => {
          const d = all.find((x) => x.year === shown && x.month === i + 1)
          if (!d)
            return (
              <div key={i} className="rounded-xl bg-paper p-2 text-center text-xs text-muted/50 ring-1 ring-line/60">
                <p className="font-semibold">{monthName(i + 1, 'short')}</p>
                <p>–</p>
              </div>
            )
          const waiting = waitingIds.has(d.id)
          return (
            <div
              key={d.id}
              title={d.note || undefined}
              className={`rounded-xl p-2 text-center text-xs ring-1 ${d.status === 'paid' ? 'bg-brand-soft text-brand ring-brand/25' : d.status === 'waived' ? 'bg-paper-2 text-muted ring-line' : waiting ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-accent-soft text-accent ring-accent/30'}`}
            >
              <p className="font-semibold">{monthName(d.month, 'short')}</p>
              <p>{waiting ? t('common.submitted') : t(`common.${d.status}`)}</p>
            </div>
          )
        })}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">{t('portal.history')}</h2>
      {payments.data?.length ? (
        <Card className="divide-y divide-line/70 p-0">
          {payments.data.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-5 py-3">
              <div className="flex-1">
                <p className={`font-medium tabular-nums ${p.status === 'reversed' || p.status === 'rejected' ? 'text-muted line-through' : ''}`}>{money(p.amount)}</p>
                <p className="text-xs text-muted">{date(p.paidAt)} · {methodLabel(p.method)}{p.txnRef && ` · ${p.txnRef}`}</p>
                {p.status === 'reversed' && p.reverseReason && <p className="text-xs text-accent">{t('ledger.reversedBy', { reason: p.reverseReason })}</p>}
              </div>
              <Badge tone={p.status === 'approved' ? 'green' : p.status === 'submitted' ? 'amber' : p.status === 'reversed' ? 'slate' : 'red'}>{t(`common.${p.status}`)}</Badge>
              {p.status === 'approved' && (
                <a href={`/c/${slug}/receipt/payment/${p.id}`} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-brand-soft px-3 text-sm font-medium text-brand ring-1 ring-brand/25 hover:bg-brand/10">
                  <Download size={14} /> {t('portal.downloadReceipt')}
                </a>
              )}
            </div>
          ))}
        </Card>
      ) : (
        <Empty>{t('common.none')}</Empty>
      )}

      <PaymentModal
        open={open}
        onClose={() => setOpen(false)}
        onDone={() => { setOpen(false); toast.show(t('portal.reported')) }}
        member={member}
        dues={unpaid}
        preselect={unpaid.map((d) => d.id)}
        asMember
        recordedBy={member.name}
      />
      <Toast message={toast.message} />
    </>
  )
}
