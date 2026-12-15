import { useState } from 'react'
import { MethodSelect } from './MethodSelect'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarClock } from 'lucide-react'
import type { Donation, PayMethod, Pledge } from '../api/types'
import { useCampaigns, usePledges, useSlug } from '../api/hooks'
import { api, ApiError } from '../api/client'
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, Progress } from './ui'
import { date, money, pct, toPoisha } from '../lib/format'
import { TODAY } from '../mocks/data'

const tone = { pending: 'red', partial: 'amber', paid: 'green', cancelled: 'slate' } as const

/** Promises with how much is paid and how much is still due. Admins can receive money or cancel. */
export function PledgeList({ manage = false, onToast }: { manage?: boolean; onToast?: (m: string) => void }) {
  const { t } = useTranslation()
  const slug = useSlug()
  const qc = useQueryClient()
  const { data, isLoading } = usePledges()
  const { data: campaigns } = useCampaigns()
  const [target, setTarget] = useState<Pledge | null>(null)
  const [form, setForm] = useState({ amount: '', method: 'cash' as PayMethod, txnRef: '' })
  const [error, setError] = useState<string | null>(null)

  const done = () => {
    void qc.invalidateQueries({ queryKey: [slug] })
  }
  const pay = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<Donation> }) => api<Pledge>(`/communities/${slug}/pledges/${id}/pay`, { method: 'POST', body }),
    onSuccess: done,
  })
  const cancel = useMutation({
    mutationFn: (id: string) => api<Pledge>(`/communities/${slug}/pledges/${id}/cancel`, { method: 'POST' }),
    onSuccess: done,
  })

  if (isLoading) return <Loading label={t('common.loading')} />
  const list = (data ?? []).filter((p) => manage || p.status !== 'cancelled')
  const open = list.filter((p) => p.status === 'pending' || p.status === 'partial')
  const outstanding = open.reduce((s, p) => s + p.amount - p.paid, 0)

  const startPay = (p: Pledge) => {
    setTarget(p)
    setForm({ amount: String((p.amount - p.paid) / 100), method: 'cash', txnRef: '' })
    setError(null)
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!target) return
    try {
      await pay.mutateAsync({ id: target.id, body: { amount: toPoisha(form.amount), method: form.method, txnRef: form.txnRef || undefined } })
      setTarget(null)
      onToast?.(t('pledges.received'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }

  return (
    <>
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted">{t('pledges.totalPending')}</span>
        <span className="font-display text-2xl font-semibold text-accent">{money(outstanding)}</span>
      </Card>
      {list.length === 0 ? (
        <Empty>{t('common.none')}</Empty>
      ) : (
        <Card className="divide-y divide-line/70 p-0">
          {list.map((p) => {
            const overdue = !!p.dueDate && (p.status === 'pending' || p.status === 'partial') && new Date(p.dueDate) < TODAY
            const campaign = campaigns?.find((c) => c.id === p.campaignId)
            return (
              <div key={p.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                      <span>{p.donorName}</span>
                      <Badge tone={tone[p.status]}>{t(`pledges.status.${p.status}`)}</Badge>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{campaign ? campaign.title : t('donate.general')}</p>
                    {p.dueDate && (
                      <p className={overdue ? 'mt-0.5 flex items-center gap-1 text-xs font-medium text-accent' : 'mt-0.5 flex items-center gap-1 text-xs text-muted'}>
                        <CalendarClock size={12} className="shrink-0" /> {overdue ? t('pledges.overdue') : t('pledges.dueBy', { date: date(p.dueDate) })}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-semibold tabular-nums">{money(p.amount)}</p>
                    {p.status !== 'paid' && p.status !== 'cancelled' && (
                      <p className="text-xs tabular-nums text-accent">{t('pledges.remaining')}: {money(p.amount - p.paid)}</p>
                    )}
                  </div>
                </div>
                {p.status === 'partial' && <div className="mt-3"><Progress value={pct(p.paid, p.amount)} /></div>}
                {manage && (p.status === 'pending' || p.status === 'partial') && (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" onClick={() => startPay(p)}>{t('pledges.receive')}</Button>
                    <Button size="sm" variant="ghost" disabled={cancel.isPending} onClick={() => cancel.mutate(p.id)}>{t('pledges.cancel')}</Button>
                  </div>
                )}
              </div>
            )
          })}
        </Card>
      )}

      {target && (
        <Modal open onClose={() => setTarget(null)} title={t('pledges.receiveTitle', { name: target.donorName })}>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-lg bg-paper p-3 text-center text-sm">
              <div><p className="text-muted">{t('pledges.promised')}</p><p className="font-semibold">{money(target.amount)}</p></div>
              <div><p className="text-muted">{t('pledges.paidSoFar')}</p><p className="font-semibold text-brand">{money(target.paid)}</p></div>
              <div><p className="text-muted">{t('pledges.remaining')}</p><p className="font-semibold text-accent">{money(target.amount - target.paid)}</p></div>
            </div>
            <Field label={`${t('common.amount')} (৳)`}>
              <Input required type="number" min={1} inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <MethodSelect value={form.method} onChange={(m) => setForm({ ...form, method: m })} />
              <Field label={`${t('donate.txn')} (${t('common.optional')})`}>
                <Input value={form.txnRef} onChange={(e) => setForm({ ...form, txnRef: e.target.value })} />
              </Field>
            </div>
            {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={pay.isPending}>{t('pledges.receive')}</Button>
          </form>
        </Modal>
      )}
    </>
  )
}
