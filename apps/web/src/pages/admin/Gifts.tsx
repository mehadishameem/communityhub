import { todayBD } from '../../lib/validate'
import { useState } from 'react'
import { MethodSelect, normMethod, useMethodLabel } from '../../components/MethodSelect'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import type { Donation, PayMethod, Pledge } from '../../api/types'
import { PurposeSelect } from '../../components/PurposeSelect'
import { useCampaigns, useCommunityMutation, useCommunityRequest, useDonations, useFunds, useMembers, usePledges } from '../../api/hooks'
import { DeleteForm, ReverseForm } from '../../components/MemberLedger'
import { useSession } from '../../lib/session'
import { PledgeList } from '../../components/PledgeList'
import { ApiError } from '../../api/client'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Field, Input, Loading, Modal, SectionTitle, Select, Toast } from '../../components/ui'
import { Tabs } from '../../components/Tabs'
import { CURRENT_YEAR } from '../../mocks/data'
import { date, money, toPoisha } from '../../lib/format'

export default function Gifts() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { data: everything, isLoading } = useDonations({ all: true })
  // Confirmed gifts, plus reversed ones (struck through, with the reason). Ones still waiting are on the Verify page.
  const data = everything?.filter((d) => !d.status || d.status === 'approved' || d.status === 'reversed')
  const methodLabel = useMethodLabel()
  const [fixing, setFixing] = useState<{ gift: Donation; mode: 'edit' | 'reverse' | 'delete' } | null>(null)
  const isOwner = useSession().session?.role === 'owner'
  const { data: members } = useMembers()
  const { data: campaigns } = useCampaigns()
  const add = useCommunityMutation<Partial<Donation>>('/donations')
  const addPledge = useCommunityMutation<Partial<Pledge>>('/pledges')
  const { data: pledges } = usePledges()
  const view = params.get('view') === 'pledges' ? 'pledges' : 'received'
  const pendingCount = pledges?.filter((p) => p.status === 'pending' || p.status === 'partial').length ?? 0
  const toast = useToast()
  const today = new Date().toISOString().slice(0, 10)
  const blank = { kind: 'gift' as 'gift' | 'pledge', dueDate: '', from: 'member' as 'member' | 'other', memberId: '', donorName: '', phone: '', amount: '', method: 'cash' as PayMethod, txnRef: '', fund: 'general', campaignId: '', date: today, note: '' }
  const [form, setForm] = useState(() => ({ ...blank, kind: (params.get('view') === 'pledges' ? 'pledge' : 'gift') as 'gift' | 'pledge' }))
  const [error, setError] = useState<string | null>(null)
  const open = params.get('new') === '1'
  const close = () => setParams(view === 'pledges' ? { view } : {})

  if (isLoading) return <Loading label={t('common.loading')} />
  const total = (data ?? []).filter((d) => d.status !== 'reversed' && d.date.startsWith(String(CURRENT_YEAR))).reduce((s, d) => s + d.amount, 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      if (form.kind === 'pledge') {
        await addPledge.mutateAsync({
          memberId: form.from === 'member' ? form.memberId : undefined,
          donorName: form.from === 'other' ? form.donorName : undefined,
          phone: form.phone || undefined,
          amount: toPoisha(form.amount),
          fund: form.fund,
          campaignId: form.campaignId || undefined,
          dueDate: form.dueDate || undefined,
          note: form.note || undefined,
        })
        setForm(blank)
        setParams({ view: 'pledges' })
        toast.show(t('pledges.recorded'))
        return
      }
      await add.mutateAsync({
        memberId: form.from === 'member' ? form.memberId : undefined,
        donorName: form.from === 'other' ? form.donorName : undefined,
        phone: form.phone || undefined,
        amount: toPoisha(form.amount),
        method: form.method,
        txnRef: form.txnRef || undefined,
        fund: form.fund,
        campaignId: form.campaignId || undefined,
        date: form.date,
        note: form.note || undefined,
      })
      setForm(blank)
      close()
      toast.show(t('gifts.recorded'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }

  return (
    <>
      <SectionTitle
        title={t('gifts.title')}
        subtitle={`${t('gifts.subtitle')} ${t('contributions.totalOneTime')}: ${money(total)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => { setForm({ ...blank, kind: 'pledge' }); setParams({ view: 'pledges', new: '1' }) }}><Plus size={16} /> {t('pledges.new')}</Button>
            <Button onClick={() => { setForm(blank); setParams({ new: '1' }) }}><Plus size={16} /> {t('gifts.record')}</Button>
          </div>
        }
      />
      <div className="mb-5">
        <Tabs
          value={view}
          onChange={(v) => setParams(v === 'pledges' ? { view: v } : {})}
          items={[
            { value: 'received', label: t('pledges.receivedTab') },
            { value: 'pledges', label: `${t('pledges.title')}${pendingCount ? ` (${pendingCount})` : ''}` },
          ]}
        />
      </div>
      {view === 'pledges' ? (
        <>
          <p className="mb-4 text-sm text-muted">{t('pledges.subtitle')}</p>
          <PledgeList manage onToast={toast.show} />
        </>
      ) : (
      <Card className="divide-y divide-line/70 p-0">
        {data?.map((d) => (
          <div key={d.id} className="px-4 py-3 sm:flex sm:items-center sm:gap-4 sm:px-5 sm:py-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  <span>{d.anonymous ? t('common.anonymous') : d.donorName}</span>
                  {d.status === 'reversed' ? <Badge tone="slate">{t('common.reversed')}</Badge> : <Badge tone={d.memberId ? 'brand' : 'slate'}>{d.memberId ? t('contributions.member') : t('contributions.nonMember')}</Badge>}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {date(d.date)} · {methodLabel(d.method)}{d.txnRef && ` · ${d.txnRef}`}
                  {d.campaignId && ` · ${campaigns?.find((c) => c.id === d.campaignId)?.title ?? ''}`}
                </p>
                {d.note && <p className="text-xs text-muted">{d.note}</p>}
                {d.status === 'reversed' && <p className="text-xs text-accent">{t('ledger.reversedBy', { reason: d.reverseReason ?? '' })}</p>}
              </div>
              <span className={`shrink-0 text-right font-semibold tabular-nums sm:w-24 ${d.status === 'reversed' ? 'text-muted line-through' : ''}`}>{money(d.amount)}</span>
            </div>
            {(d.status !== 'reversed' || isOwner) && (
              <div className="-mr-2 mt-1 flex flex-wrap justify-end gap-1 sm:mt-0">
                {d.status !== 'reversed' && <Button size="sm" variant="ghost" onClick={() => setFixing({ gift: d, mode: 'edit' })}>{t('ledger.edit')}</Button>}
                {d.status !== 'reversed' && <Button size="sm" variant="ghost" className="text-accent" onClick={() => setFixing({ gift: d, mode: 'reverse' })}>{t('ledger.reverse')}</Button>}
                {isOwner && <Button size="sm" variant="ghost" className="text-accent" onClick={() => setFixing({ gift: d, mode: 'delete' })}>{t('ledger.delete')}</Button>}
              </div>
            )}
          </div>
        ))}
      </Card>
      )}

      <Modal open={open} onClose={close} title={form.kind === 'pledge' ? t('pledges.new') : t('gifts.record')}>
        <form onSubmit={submit} className="space-y-4">
          <Tabs
            value={form.from}
            onChange={(v) => setForm({ ...form, from: v })}
            items={[{ value: 'member', label: t('gifts.fromMember') }, { value: 'other', label: t('gifts.fromOther') }]}
          />
          {form.from === 'member' ? (
            <Field label={t('gifts.pickMember')}>
              <Select required value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value })}>
                <option value="">—</option>
                {members?.filter((m) => m.status === 'active').map((m) => (
                  <option key={m.id} value={m.id}>{m.name} · {t(`members.${m.type}`)}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('common.name')}><Input required value={form.donorName} onChange={(e) => setForm({ ...form, donorName: e.target.value })} /></Field>
              <Field label={`${t('common.phone')} (${t('common.optional')})`}><Input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={`${t('common.amount')} (৳)`}><Input required type="number" min={1} inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            {form.kind === 'pledge' ? (
              <Field label={`${t('pledges.dueDate')} (${t('common.optional')})`}><Input type="date" min={todayBD()} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
            ) : (
              <Field label={t('common.date')}><Input type="date" required max={todayBD()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            )}
            {form.kind === 'gift' && <MethodSelect value={form.method} onChange={(m) => setForm({ ...form, method: m })} />}
            {form.kind === 'gift' && <Field label={`${t('donate.txn')} (${t('common.optional')})`}><Input value={form.txnRef} onChange={(e) => setForm({ ...form, txnRef: e.target.value })} /></Field>}
            <div className="col-span-2"><PurposeSelect value={form} onChange={(p) => setForm({ ...form, ...p })} /></div>
          </div>
          {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending || addPledge.isPending}>{form.kind === 'pledge' ? t('pledges.new') : t('gifts.record')}</Button>
        </form>
      </Modal>
      {fixing && (
        <Modal open onClose={() => setFixing(null)} title={fixing.mode === 'edit' ? t('gifts.edit') : fixing.mode === 'delete' ? t('gifts.deleteTitle') : t('gifts.reverseTitle')}>
          <p className="mb-3 text-sm"><span className="font-medium">{fixing.gift.anonymous ? t('common.anonymous') : fixing.gift.donorName}</span> · {money(fixing.gift.amount)} · {date(fixing.gift.date)}</p>
          {fixing.mode === 'edit' ? (
            <GiftEdit gift={fixing.gift} onDone={(m) => { setFixing(null); toast.show(m) }} onCancel={() => setFixing(null)} />
          ) : fixing.mode === 'delete' ? (
            <DeleteForm path={`/donations/${fixing.gift.id}`} help={t('gifts.deleteHelp')} onDone={(m) => { setFixing(null); toast.show(m) }} onCancel={() => setFixing(null)} />
          ) : (
            <ReverseForm path={`/donations/${fixing.gift.id}/reverse`} help={t('gifts.reverseHelp')} onDone={(m) => { setFixing(null); toast.show(m) }} onCancel={() => setFixing(null)} />
          )}
        </Modal>
      )}
      <Toast message={toast.message} />
    </>
  )
}

/** Fix a gift's details. The old and new values are kept in the activity log. */
function GiftEdit({ gift, onDone, onCancel }: { gift: Donation; onDone: (m: string) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const { data: funds } = useFunds()
  const req = useCommunityRequest()
  const [form, setForm] = useState({
    donorName: gift.anonymous ? '' : gift.donorName,
    anonymous: gift.anonymous,
    amount: String(gift.amount / 100),
    date: gift.date,
    method: normMethod(gift.method) as PayMethod,
    txnRef: gift.txnRef ?? '',
    fund: gift.fund,
    note: gift.note ?? '',
    reason: '',
  })
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await req.mutateAsync({
        path: `/donations/${gift.id}`,
        method: 'PATCH',
        body: {
          ...(gift.memberId || form.anonymous ? {} : { donorName: form.donorName }),
          anonymous: form.anonymous,
          amount: toPoisha(form.amount),
          date: form.date,
          method: form.method,
          txnRef: form.txnRef,
          ...(gift.campaignId ? {} : { fund: form.fund }),
          note: form.note,
          reason: form.reason || undefined,
        },
      })
      onDone(t('ledger.saved'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      {!gift.memberId && !form.anonymous && <Field label={t('common.name')}><Input required value={form.donorName} onChange={(e) => setForm({ ...form, donorName: e.target.value })} /></Field>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.anonymous} onChange={(e) => setForm({ ...form, anonymous: e.target.checked })} /> {t('common.anonymous')}</label>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`${t('common.amount')} (৳)`}><Input required type="number" min={1} inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label={t('common.date')}><Input type="date" required max={todayBD()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <MethodSelect value={form.method} onChange={(m) => setForm({ ...form, method: m })} />
        <Field label={t('donate.txn')}><Input value={form.txnRef} onChange={(e) => setForm({ ...form, txnRef: e.target.value })} /></Field>
        {!gift.campaignId && (
          <div className="col-span-2">
            <Field label={t('common.fund')}>
              <Select value={form.fund} onChange={(e) => setForm({ ...form, fund: e.target.value })}>
                {funds?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </Field>
          </div>
        )}
      </div>
      <Field label={`${t('gifts.note')} (${t('common.optional')})`}><Input maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
      <Field label={`${t('ledger.reason')} (${t('common.optional')})`}><Input maxLength={300} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
      {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={req.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}
