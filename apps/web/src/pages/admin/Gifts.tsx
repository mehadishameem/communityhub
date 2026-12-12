import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import type { Donation, PaymentMethod } from '../../api/types'
import { useCampaigns, useCommunity, useCommunityMutation, useDonations, useFunds, useMembers } from '../../api/hooks'
import { ApiError } from '../../api/client'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Field, Input, Loading, Modal, SectionTitle, Select, Toast } from '../../components/ui'
import { Tabs } from '../../components/Tabs'
import { CURRENT_YEAR } from '../../mocks/data'
import { date, money, toPoisha } from '../../lib/format'

export default function Gifts() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { data: community } = useCommunity()
  const { data, isLoading } = useDonations()
  const { data: members } = useMembers()
  const { data: funds } = useFunds()
  const { data: campaigns } = useCampaigns()
  const add = useCommunityMutation<Partial<Donation>>('/donations')
  const toast = useToast()
  const today = new Date().toISOString().slice(0, 10)
  const blank = { from: 'member' as 'member' | 'other', memberId: '', donorName: '', phone: '', amount: '', method: 'cash' as PaymentMethod['type'], txnRef: '', fund: 'general', campaignId: '', date: today, note: '' }
  const [form, setForm] = useState(blank)
  const [error, setError] = useState<string | null>(null)
  const open = params.get('new') === '1'
  const close = () => setParams({})

  if (isLoading) return <Loading label={t('common.loading')} />
  const total = (data ?? []).filter((d) => d.date.startsWith(String(CURRENT_YEAR))).reduce((s, d) => s + d.amount, 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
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
        action={<Button onClick={() => setParams({ new: '1' })}><Plus size={16} /> {t('gifts.record')}</Button>}
      />
      <Card className="divide-y divide-line/70 p-0">
        {data?.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{d.anonymous ? t('common.anonymous') : d.donorName}</p>
              <p className="text-xs text-muted">
                {date(d.date)} · {d.method}{d.txnRef && ` · ${d.txnRef}`}
                {d.campaignId && ` · ${campaigns?.find((c) => c.id === d.campaignId)?.title ?? ''}`}
              </p>
            </div>
            <Badge tone={d.memberId ? 'brand' : 'slate'}>{d.memberId ? t('contributions.member') : t('contributions.nonMember')}</Badge>
            <span className="w-24 text-right font-semibold tabular-nums">{money(d.amount)}</span>
          </div>
        ))}
      </Card>

      <Modal open={open} onClose={close} title={t('gifts.record')}>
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
            <Field label={t('common.date')}><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label={t('common.method')}>
              <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod['type'] })}>
                {community?.paymentMethods.map((m) => <option key={m.id} value={m.type}>{m.label}</option>)}
              </Select>
            </Field>
            <Field label={`${t('donate.txn')} (${t('common.optional')})`}><Input value={form.txnRef} onChange={(e) => setForm({ ...form, txnRef: e.target.value })} /></Field>
            {community?.modules.funds && (
              <Field label={t('common.fund')}>
                <Select value={form.fund} onChange={(e) => setForm({ ...form, fund: e.target.value })}>
                  {funds?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </Select>
              </Field>
            )}
            {community?.modules.campaigns && (
              <Field label={t('donate.campaign')}>
                <Select value={form.campaignId} onChange={(e) => setForm({ ...form, campaignId: e.target.value })}>
                  <option value="">{t('donate.general')}</option>
                  {campaigns?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </Select>
              </Field>
            )}
          </div>
          {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending}>{t('gifts.record')}</Button>
        </form>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
