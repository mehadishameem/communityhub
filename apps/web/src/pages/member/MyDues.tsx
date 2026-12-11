import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Download } from 'lucide-react'
import { useDues, useMembers, usePayments } from '../../api/hooks'
import { CURRENT_YEAR } from '../../mocks/data'
import { useSession } from '../../lib/session'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Empty, Loading, SectionTitle, Toast } from '../../components/ui'
import { PaymentModal } from '../../components/PaymentModal'
import { date, money, monthName } from '../../lib/format'

export default function MyDues() {
  const { t } = useTranslation()
  const { session } = useSession()
  const memberId = session?.memberId ?? ''
  const { data: members } = useMembers()
  const member = members?.find((m) => m.id === memberId)
  const dues = useDues({ year: CURRENT_YEAR, memberId })
  const payments = usePayments({ memberId })
  const [open, setOpen] = useState(false)
  const toast = useToast()

  if (dues.isLoading || !member) return <Loading label={t('common.loading')} />

  const waitingIds = new Set(payments.data?.filter((p) => p.status === 'submitted').flatMap((p) => p.dueIds))
  const unpaid = dues.data?.filter((d) => d.status === 'due' && !waitingIds.has(d.id)) ?? []
  const owe = unpaid.reduce((s, d) => s + d.amount, 0)

  return (
    <>
      <SectionTitle title={t('portal.title')} subtitle={`${member.name} · ${member.memberNo}`} />

      <Card className={owe > 0 ? 'bg-gradient-to-br from-rose-50 to-white' : 'bg-gradient-to-br from-emerald-50 to-white'}>
        {owe > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-slate-600">{t('portal.owe')}</p>
              <p className="text-3xl font-bold tabular-nums text-rose-600">{money(owe)}</p>
              <p className="mt-1 text-sm text-slate-500">{unpaid.map((d) => monthName(d.month, 'short')).join(', ')}</p>
            </div>
            <Button size="lg" onClick={() => setOpen(true)}>{t('portal.payNow')}</Button>
          </div>
        ) : (
          <p className="flex items-center gap-2 font-medium text-emerald-700"><CheckCircle2 /> {t('portal.allClear')}</p>
        )}
      </Card>

      <div className="mt-6 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
        {dues.data?.map((d) => {
          const waiting = waitingIds.has(d.id)
          return (
            <div
              key={d.id}
              className={`rounded-xl p-2 text-center text-xs ring-1 ${d.status === 'paid' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : waiting ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-rose-50 text-rose-700 ring-rose-200'}`}
            >
              <p className="font-semibold">{monthName(d.month, 'short')}</p>
              <p>{waiting ? t('common.submitted') : t(`common.${d.status}`)}</p>
            </div>
          )
        })}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">{t('portal.history')}</h2>
      {payments.data?.length ? (
        <Card className="divide-y divide-slate-100 p-0">
          {payments.data.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-5 py-3">
              <div className="flex-1">
                <p className="font-medium tabular-nums">{money(p.amount)}</p>
                <p className="text-xs text-slate-500">{date(p.paidAt)} · {p.method}{p.txnRef && ` · ${p.txnRef}`}</p>
              </div>
              <Badge tone={p.status === 'approved' ? 'green' : p.status === 'submitted' ? 'amber' : 'red'}>{t(`common.${p.status}`)}</Badge>
              {p.status === 'approved' && (
                <Button variant="ghost" size="sm" aria-label={t('portal.downloadReceipt')} onClick={() => window.print()}>
                  <Download size={14} /> <span className="hidden sm:inline">{t('portal.downloadReceipt')}</span>
                </Button>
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
