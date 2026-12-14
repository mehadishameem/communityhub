import { useMemo, useState } from 'react'
import { MethodSelect, normMethod, useMethodLabel } from './MethodSelect'
import { useTranslation } from 'react-i18next'
import type { Due, Member, Payment, PayMethod } from '../api/types'
import { useCommunity, useCommunityRequest, useDues, useFunds, usePayments } from '../api/hooks'
import { ApiError } from '../api/client'
import { Badge, Button, Field, Input, Loading, Modal, Select } from './ui'
import { cn } from '../lib/cn'
import { useSession } from '../lib/session'
import { CURRENT_YEAR } from '../mocks/data'
import { date, money, monthName, toPoisha, yearStr } from '../lib/format'

const ym = (d: { year: number; month: number }) => d.year * 100 + d.month
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)

type Panel =
  | { kind: 'month'; due: Due }
  | { kind: 'edit'; payment: Payment }
  | { kind: 'reverse'; payment: Payment }
  | { kind: 'delete'; payment: Payment }
  | { kind: 'advance' }
  | null

/**
 * Everything about one permanent member's dues, across all years: what they owe, every month,
 * every payment, and the tools to fix mistakes (fix details, reverse, waive, change a month's amount).
 */
export function MemberLedger({ member, onClose, onPay, onToast }: { member: Member; onClose: () => void; onPay: (unpaid: Due[]) => void; onToast: (m: string) => void }) {
  const isOwner = useSession().session?.role === 'owner'
  const { t } = useTranslation()
  const dues = useDues({ memberId: member.id })
  const payments = usePayments({ memberId: member.id })
  const [panel, setPanel] = useState<Panel>(null)
  const methodLabel = useMethodLabel()

  const all = useMemo(() => [...(dues.data ?? [])].sort((a, b) => ym(a) - ym(b)), [dues.data])
  const years = useMemo(() => [...new Set(all.map((d) => d.year))].sort((a, b) => b - a), [all])
  const [year, setYear] = useState<number | null>(null)
  const shown = year ?? years[0] ?? CURRENT_YEAR
  const waiting = new Set(payments.data?.filter((p) => p.status === 'submitted').flatMap((p) => p.dueIds))
  const unpaid = all.filter((d) => d.status === 'due' && !waiting.has(d.id))
  const owe = unpaid.reduce((s, d) => s + d.amount, 0)
  const earlier = unpaid.filter((d) => d.year < CURRENT_YEAR)
  const byId = new Map(all.map((d) => [d.id, d]))
  const label = (d: Due) => `${monthName(d.month, 'short')} ${yearStr(d.year)}`

  return (
    <Modal open onClose={onClose} title={`${member.name}${member.memberNo ? ` · ${member.memberNo}` : ''}`}>
      {dues.isLoading || payments.isLoading ? (
        <Loading label={t('common.loading')} variant="card" />
      ) : (
        <div className="space-y-5">
          <div className={cn('rounded-xl px-4 py-3', owe ? 'bg-accent-soft' : 'bg-brand-soft')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted">{t('ledger.owesAll')}</p>
                <p className={cn('text-2xl font-bold tabular-nums', owe ? 'text-accent' : 'text-brand')}>{owe ? money(owe) : t('ledger.allClear')}</p>
                {owe > 0 && <p className="text-xs text-muted">{unpaid.map(label).join(', ')}</p>}
                {earlier.length > 0 && <p className="mt-1 text-xs font-medium text-accent">{t('ledger.arrears')}: {money(earlier.reduce((s, d) => s + d.amount, 0))}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {owe > 0 && <Button size="sm" onClick={() => onPay(unpaid)}>{t('dash.recordPayment')}</Button>}
                {owe === 0 && member.status === 'active' && <Button size="sm" variant="secondary" onClick={() => setPanel({ kind: 'advance' })}>{t('ledger.advance')}</Button>}
              </div>
            </div>
          </div>
          {member.duesSince && <p className="text-xs text-muted">{t('ledger.since', { date: date(member.duesSince) })}</p>}

          {panel?.kind === 'advance' && <AdvanceForm member={member} onDone={(m) => { setPanel(null); onToast(m) }} onCancel={() => setPanel(null)} />}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium">{t('duesPage.title')}</p>
              {years.length > 1 && (
                <Select aria-label={t('ledger.yearOf')} className="w-28 py-1.5 text-sm" value={shown} onChange={(e) => setYear(Number(e.target.value))}>
                  {years.map((y) => <option key={y} value={y}>{yearStr(y)}</option>)}
                </Select>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {Array.from({ length: 12 }, (_, i) => {
                const d = all.find((x) => x.year === shown && x.month === i + 1)
                const isWaiting = d && waiting.has(d.id)
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!d}
                    onClick={() => d && setPanel({ kind: 'month', due: d })}
                    className={cn(
                      'rounded-lg px-1 py-1.5 text-center text-[11px] ring-1 transition',
                      !d && 'bg-paper text-muted/50 ring-line/60',
                      d?.status === 'paid' && 'bg-brand-soft text-brand ring-brand/25',
                      d?.status === 'waived' && 'bg-paper-2 text-muted ring-line line-through',
                      d?.status === 'due' && (isWaiting ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-accent-soft text-accent ring-accent/30'),
                      panel?.kind === 'month' && panel.due.id === d?.id && 'ring-2 ring-ink',
                    )}
                  >
                    <span className="block font-semibold">{monthName(i + 1, 'short')}</span>
                    <span className="block">{d ? (isWaiting ? t('common.submitted') : d.status === 'paid' ? '✓' : d.status === 'waived' ? t('common.waived') : money(d.amount)) : '–'}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {panel?.kind === 'month' && <MonthPanel due={panel.due} waiting={waiting.has(panel.due.id)} onDone={(m) => { setPanel(null); onToast(m) }} onCancel={() => setPanel(null)} />}

          <div>
            <p className="mb-2 text-sm font-medium">{t('ledger.payments')}</p>
            {payments.data?.length ? (
              <ul className="divide-y divide-line/70 rounded-xl ring-1 ring-line">
                {payments.data.map((p) => (
                  <li key={p.id} className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className={cn('font-medium tabular-nums', p.status === 'reversed' || p.status === 'rejected' ? 'text-muted line-through' : '')}>{money(p.amount)}</p>
                        <p className="text-xs text-muted">
                          {date(p.paidAt)} · {methodLabel(p.method)}{p.txnRef && ` · ${p.txnRef}`}
                        </p>
                        <p className="text-xs text-muted">{t('ledger.monthsOf', { months: p.dueIds.map((id) => byId.get(id)).filter(Boolean).map((d) => label(d!)).join(', ') || '—' })}</p>
                        {p.status === 'reversed' && <p className="text-xs text-accent">{t('ledger.reversedBy', { reason: p.reverseReason ?? '' })}</p>}
                      </div>
                      <Badge tone={p.status === 'approved' ? 'green' : p.status === 'submitted' ? 'amber' : p.status === 'reversed' ? 'slate' : 'red'}>{t(`common.${p.status}`)}</Badge>
                    </div>
                    {(p.status === 'approved' || isOwner) && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {p.status === 'approved' && <Button size="sm" variant="ghost" onClick={() => setPanel({ kind: 'edit', payment: p })}>{t('ledger.edit')}</Button>}
                        {p.status === 'approved' && <Button size="sm" variant="ghost" className="text-accent" onClick={() => setPanel({ kind: 'reverse', payment: p })}>{t('ledger.reverse')}</Button>}
                        {isOwner && <Button size="sm" variant="ghost" className="text-accent" onClick={() => setPanel({ kind: 'delete', payment: p })}>{t('ledger.delete')}</Button>}
                      </div>
                    )}
                    {panel && (panel.kind === 'edit' || panel.kind === 'reverse' || panel.kind === 'delete') && panel.payment.id === p.id && (
                      <div className="mt-2">
                        {panel.kind === 'edit' ? (
                          <PaymentEdit payment={p} onDone={(m) => { setPanel(null); onToast(m) }} onCancel={() => setPanel(null)} />
                        ) : panel.kind === 'delete' ? (
                          <DeleteForm path={`/payments/${p.id}`} help={t(p.status === 'approved' ? 'ledger.deletePaymentHelp' : 'ledger.deleteHelp')} onDone={(m) => { setPanel(null); onToast(m) }} onCancel={() => setPanel(null)} />
                        ) : (
                          <ReverseForm path={`/payments/${p.id}/reverse`} help={t('ledger.reverseHelp')} onDone={(m) => { setPanel(null); onToast(m) }} onCancel={() => setPanel(null)} />
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t('common.none')}</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback)

function Box({ children }: { children: React.ReactNode }) {
  return <div className="space-y-3 rounded-xl bg-paper p-3 ring-1 ring-line">{children}</div>
}

function Actions({ busy, onCancel, label, danger }: { busy: boolean; onCancel: () => void; label: string; danger?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" size="sm" variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>
      <Button type="submit" size="sm" disabled={busy} className={danger ? 'bg-accent hover:bg-accent/90' : undefined}>{label}</Button>
    </div>
  )
}

/** The creator only: remove a payment or gift record for good. The change history keeps a copy. */
export function DeleteForm({ path, help, onDone, onCancel }: { path: string; help: string; onDone: (m: string) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const req = useCommunityRequest()
  const [error, setError] = useState<string | null>(null)
  return (
    <Box>
      <p className="text-xs text-muted">{help}</p>
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" disabled={req.isPending} onClick={onCancel}>{t('common.cancel')}</Button>
        <Button
          type="button"
          size="sm"
          variant="danger"
          busy={req.isPending}
          onClick={async () => {
            setError(null)
            try {
              await req.mutateAsync({ path, method: 'DELETE' })
              onDone(t('ledger.deleted'))
            } catch (err) {
              setError(errorText(err, t('common.error')))
            }
          }}
        >
          {req.isPending ? t('common.working') : t('ledger.deleteConfirm')}
        </Button>
      </div>
    </Box>
  )
}

/** Take back a confirmed payment or gift. A reason is required, and the record stays. */
export function ReverseForm({ path, help, onDone, onCancel }: { path: string; help: string; onDone: (m: string) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const req = useCommunityRequest()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        try {
          await req.mutateAsync({ path, body: { reason } })
          onDone(t('common.reversed'))
        } catch (err) {
          setError(errorText(err, t('common.error')))
        }
      }}
    >
      <Box>
        <p className="text-xs text-muted">{help}</p>
        <Field label={t('ledger.reasonRequired')}><Input required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Actions busy={req.isPending} onCancel={onCancel} label={t('ledger.reverse')} danger />
      </Box>
    </form>
  )
}

function PaymentEdit({ payment, onDone, onCancel }: { payment: Payment; onDone: (m: string) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const { data: funds } = useFunds()
  const req = useCommunityRequest()
  const [form, setForm] = useState({ method: normMethod(payment.method) as PayMethod, txnRef: payment.txnRef ?? '', paidAt: payment.paidAt, fund: payment.fund, reason: '' })
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        try {
          await req.mutateAsync({ path: `/payments/${payment.id}`, method: 'PATCH', body: { ...form, reason: form.reason || undefined } })
          onDone(t('ledger.saved'))
        } catch (err) {
          setError(errorText(err, t('common.error')))
        }
      }}
    >
      <Box>
        <p className="text-xs text-muted">{t('ledger.editHelp')}</p>
        <div className="grid grid-cols-2 gap-3">
          <MethodSelect value={form.method} onChange={(m) => setForm({ ...form, method: m })} />
          <Field label={t('donate.txn')}><Input value={form.txnRef} onChange={(e) => setForm({ ...form, txnRef: e.target.value })} /></Field>
          <Field label={t('common.date')}><Input type="date" required max={today()} value={form.paidAt} onChange={(e) => setForm({ ...form, paidAt: e.target.value })} /></Field>
          <Field label={t('common.fund')}>
            <Select value={form.fund} onChange={(e) => setForm({ ...form, fund: e.target.value })}>
              {funds?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={`${t('ledger.reason')} (${t('common.optional')})`}><Input maxLength={300} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Actions busy={req.isPending} onCancel={onCancel} label={t('common.save')} />
      </Box>
    </form>
  )
}

function MonthPanel({ due, waiting, onDone, onCancel }: { due: Due; waiting: boolean; onDone: (m: string) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const req = useCommunityRequest()
  const [mode, setMode] = useState<'waive' | 'amount' | null>(null)
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState(String(due.amount / 100))
  const [error, setError] = useState<string | null>(null)
  const title = `${monthName(due.month)} ${yearStr(due.year)} · ${money(due.amount)}`
  const send = async (body: object) => {
    setError(null)
    try {
      await req.mutateAsync({ path: `/dues/${due.id}/edit`, body })
      onDone(t('ledger.saved'))
    } catch (err) {
      setError(errorText(err, t('common.error')))
    }
  }
  return (
    <Box>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        <Badge tone={due.status === 'paid' ? 'green' : due.status === 'waived' ? 'slate' : 'red'}>{t(`common.${due.status}`)}</Badge>
      </div>
      {due.advance && <p className="text-xs text-muted">{t('ledger.advanceTag')}</p>}
      {due.note && <p className="text-xs text-muted">{t('ledger.reason')}: {due.note}</p>}
      {due.status === 'paid' && <p className="text-xs text-muted">{t('ledger.paidHint')}</p>}
      {waiting && <p className="text-xs text-amber-800">{t('common.submitted')}</p>}
      {due.status === 'waived' && (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>
          <Button size="sm" disabled={req.isPending} onClick={() => send({ action: 'unwaive' })}>{t('ledger.unwaive')}</Button>
        </div>
      )}
      {due.status === 'due' && !waiting && !mode && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>
          <Button size="sm" variant="secondary" onClick={() => setMode('amount')}>{t('ledger.changeAmount')}</Button>
          <Button size="sm" variant="secondary" onClick={() => setMode('waive')}>{t('ledger.waive')}</Button>
        </div>
      )}
      {mode && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void send(mode === 'waive' ? { action: 'waive', reason } : { action: 'amount', amount: toPoisha(amount), reason })
          }}
        >
          {mode === 'waive' && <p className="text-xs text-muted">{t('ledger.waiveHelp')}</p>}
          {mode === 'amount' && <Field label={`${t('common.amount')} (৳)`}><Input type="number" min={0} required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>}
          <Field label={t('ledger.reasonRequired')}><Input required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Actions busy={req.isPending} onCancel={() => setMode(null)} label={mode === 'waive' ? t('ledger.waive') : t('common.save')} />
        </form>
      )}
      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
    </Box>
  )
}

function AdvanceForm({ member, onDone, onCancel }: { member: Member; onDone: (m: string) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const { data: community } = useCommunity()
  const req = useCommunityRequest()
  const [months, setMonths] = useState(3)
  const [method, setMethod] = useState<PayMethod>('cash')
  const [txnRef, setTxnRef] = useState('')
  const [error, setError] = useState<string | null>(null)
  const each = community?.monthlyDue ?? 0
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        try {
          await req.mutateAsync({ path: '/dues/advance', body: { memberId: member.id, months, method, txnRef } })
          onDone(t('ledger.advanceDone'))
        } catch (err) {
          setError(errorText(err, t('common.error')))
        }
      }}
    >
      <Box>
        <p className="text-xs text-muted">{t('ledger.advanceHelp')}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('ledger.advanceMonths')}>
            <Select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 9, 12].map((n) => <option key={n} value={n}>{t('ledger.months', { count: n })}</option>)}
            </Select>
          </Field>
          <MethodSelect value={method} onChange={setMethod} />
        </div>
        {method !== 'cash' && <Field label={t('donate.txn')}><Input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} /></Field>}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">{t('duesPage.total')}</span>
          <span className="font-semibold tabular-nums">{money(each * months)}</span>
        </div>
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Actions busy={req.isPending} onCancel={onCancel} label={t('ledger.advance')} />
      </Box>
    </form>
  )
}
