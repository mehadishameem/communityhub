import { useTranslation } from 'react-i18next'
import { Check, X } from 'lucide-react'
import { useDues, useMembers, usePaymentAction, usePayments } from '../../api/hooks'
import { useToast } from '../../lib/useToast'
import { Button, Card, Empty, Loading, SectionTitle, Toast } from '../../components/ui'
import { date, money, monthName } from '../../lib/format'

export default function Approvals() {
  const { t } = useTranslation()
  const pending = usePayments({ status: 'submitted' })
  const { data: members } = useMembers()
  const { data: dues } = useDues({})
  const action = usePaymentAction()
  const toast = useToast()

  if (pending.isLoading) return <Loading label={t('common.loading')} />

  return (
    <>
      <SectionTitle title={t('approvals.title')} subtitle={t('approvals.subtitle')} />
      {!pending.data?.length ? (
        <Empty>{t('dash.noPending')}</Empty>
      ) : (
        <div className="space-y-3">
          {pending.data.map((p) => {
            const m = members?.find((x) => x.id === p.memberId)
            const months = dues?.filter((d) => p.dueIds.includes(d.id)).map((d) => monthName(d.month, 'short')).join(', ')
            return (
              <Card key={p.id} className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{m?.name}</p>
                  <p className="text-sm text-slate-500">{months} · {date(p.paidAt)}</p>
                  <p className="mt-1 text-sm">
                    <span className="uppercase text-slate-500">{p.method}</span> · {t('approvals.txn')}{' '}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5">{p.txnRef || '—'}</code>
                  </p>
                </div>
                <p className="text-xl font-semibold tabular-nums">{money(p.amount)}</p>
                <div className="flex gap-2">
                  <Button variant="danger" size="sm" disabled={action.isPending} onClick={() => action.mutate({ id: p.id, action: 'reject' }, { onSuccess: () => toast.show(t('common.rejected')) })}>
                    <X size={14} /> {t('common.reject')}
                  </Button>
                  <Button size="sm" disabled={action.isPending} onClick={() => action.mutate({ id: p.id, action: 'approve' }, { onSuccess: () => toast.show(t('common.approved')) })}>
                    <Check size={14} /> {t('common.approve')}
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
      <Toast message={toast.message} />
    </>
  )
}
