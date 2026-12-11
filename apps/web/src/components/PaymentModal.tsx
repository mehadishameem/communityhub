import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Due, Member, Payment, PaymentMethod } from '../api/types'
import { useCommunity, useCommunityMutation, useFunds } from '../api/hooks'
import { ApiError } from '../api/client'
import { Button, Field, Input, Modal, Select } from './ui'
import { money, monthName } from '../lib/format'
import { cn } from '../lib/cn'

interface Props {
  open: boolean
  onClose: () => void
  onDone: () => void
  member: Member
  dues: Due[] // unpaid dues to choose from
  preselect?: string[]
  asMember?: boolean
  recordedBy: string
}

export function PaymentModal({ open, onClose, onDone, member, dues, preselect, asMember, recordedBy }: Props) {
  const { t } = useTranslation()
  const { data: community } = useCommunity()
  const { data: funds } = useFunds()
  const mutation = useCommunityMutation<Partial<Payment> & { asMember?: boolean }>('/payments')
  const [selected, setSelected] = useState<string[]>([])
  const [method, setMethod] = useState<PaymentMethod['type']>(asMember ? 'bkash' : 'cash')
  const [txnRef, setTxnRef] = useState('')
  const [fund, setFund] = useState('general')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setSelected(preselect ?? dues.slice(0, 1).map((d) => d.id))
      setTxnRef('')
      setError(null)
    }
  }, [open, preselect, dues])

  const total = dues.filter((d) => selected.includes(d.id)).reduce((s, d) => s + d.amount, 0)
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await mutation.mutateAsync({ memberId: member.id, dueIds: selected, method, txnRef, fund, asMember, recordedBy })
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={asMember ? t('portal.payNow') : t('duesPage.record', { name: member.name })}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">{t('portal.choose')}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {dues.map((d) => (
              <button
                type="button"
                key={d.id}
                onClick={() => toggle(d.id)}
                aria-pressed={selected.includes(d.id)}
                className={cn(
                  'rounded-xl px-2 py-2 text-sm ring-1 transition',
                  selected.includes(d.id) ? 'bg-brand text-white ring-brand' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50',
                )}
              >
                {monthName(d.month, 'short')}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('common.method')}>
            <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod['type'])}>
              {community?.paymentMethods.map((m) => <option key={m.id} value={m.type}>{m.label}</option>)}
            </Select>
          </Field>
          {community?.modules.funds && !asMember ? (
            <Field label={t('common.fund')}>
              <Select value={fund} onChange={(e) => setFund(e.target.value)}>
                {funds?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </Field>
          ) : <div />}
        </div>
        {(method === 'bkash' || method === 'nagad' || method === 'bank') && (
          <Field label={t('donate.txn')} hint={t('duesPage.txnHelp')}>
            <Input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} placeholder="8N7A6K2L9Q" />
          </Field>
        )}
        {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
          <span className="text-sm text-slate-600">{t('duesPage.total')}</span>
          <span className="text-lg font-semibold tabular-nums">{money(total)}</span>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={!selected.length || mutation.isPending}>
          {asMember ? t('common.submit') : t('dash.recordPayment')}
        </Button>
      </form>
    </Modal>
  )
}
