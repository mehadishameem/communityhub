import { useTranslation } from 'react-i18next'
import { useMethodLabel } from '../../components/MethodSelect'
import { Check, X } from 'lucide-react'
import { useDonationAction, useDonations, useDues, useMembers, usePaymentAction, usePayments } from '../../api/hooks'
import { useToast } from '../../lib/useToast'
import { Button, Card, Empty, Loading, SectionTitle, Toast } from '../../components/ui'
import { date, money, monthName } from '../../lib/format'

export default function Approvals() {
  const { t } = useTranslation()
  const methodLabel = useMethodLabel()
  const pendingQ = usePayments({ status: 'submitted' })
  // Approved or rejected rows leave the list at once, before the server answers.
  const pending = { ...pendingQ, data: pendingQ.data?.filter((p) => p.status === 'submitted') }
  const { data: members } = useMembers()
  const { data: dues } = useDues({})
  const action = usePaymentAction()
  const gifts = useDonations({ all: true })
  const giftAction = useDonationAction()
  const toast = useToast()
  const pendingGifts = gifts.data?.filter((d) => d.status === 'submitted') ?? []

  if (pending.isLoading) return <Loading label={t('common.loading')} />

  return (
    <>
      <SectionTitle title={t('approvals.title')} subtitle={t('approvals.subtitle')} />
      {pendingGifts.length > 0 && (
        <div className="mb-6 space-y-3">
          <h2 className="font-semibold">{t('approvals.gifts')}</h2>
          {pendingGifts.map((d) => (
            <Card key={d.id} className="flex flex-wrap items-center gap-4">
              <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                <p className="font-semibold">{t('approvals.from', { name: d.donorName })}</p>
                <p className="text-sm text-muted">{date(d.date)}{d.phone ? ` · ${d.phone}` : ''}</p>
                <p className="mt-1 text-sm">
                  <span className="text-muted">{methodLabel(d.method)}</span> · {t('approvals.txn')}{' '}
                  <code className="rounded bg-paper-2 px-1.5 py-0.5">{d.txnRef || '—'}</code>
                </p>
              </div>
              <p className="text-xl font-semibold tabular-nums">{money(d.amount)}</p>
              <div className="ml-auto flex gap-2">
                <Button variant="danger" size="sm" disabled={giftAction.isPending} onClick={() => giftAction.mutate({ id: d.id, action: 'reject' }, { onSuccess: () => toast.show(t('common.rejected')) })}>
                  <X size={14} /> {t('common.reject')}
                </Button>
                <Button size="sm" disabled={giftAction.isPending} onClick={() => giftAction.mutate({ id: d.id, action: 'approve' }, { onSuccess: () => toast.show(t('common.approved')) })}>
                  <Check size={14} /> {t('common.approve')}
                </Button>
              </div>
            </Card>
          ))}
          {pending.data?.length ? <h2 className="pt-4 font-semibold">{t('approvals.dues')}</h2> : null}
        </div>
      )}
      {!pending.data?.length ? (
        pendingGifts.length ? null : <Empty>{t('dash.noPending')}</Empty>
      ) : (
        <div className="space-y-3">
          {pending.data.map((p) => {
            const m = members?.find((x) => x.id === p.memberId)
            const months = dues?.filter((d) => p.dueIds.includes(d.id)).map((d) => monthName(d.month, 'short')).join(', ')
            return (
              <Card key={p.id} className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                  <p className="font-semibold">{m?.name}</p>
                  <p className="text-sm text-muted">{months} · {date(p.paidAt)}</p>
                  <p className="mt-1 text-sm">
                    <span className="text-muted">{methodLabel(p.method)}</span> · {t('approvals.txn')}{' '}
                    <code className="rounded bg-paper-2 px-1.5 py-0.5">{p.txnRef || '—'}</code>
                  </p>
                </div>
                <p className="text-xl font-semibold tabular-nums">{money(p.amount)}</p>
                <div className="ml-auto flex gap-2">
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
