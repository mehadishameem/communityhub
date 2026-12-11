import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Banknote, Check, Copy, Smartphone, Wallet } from 'lucide-react'
import type { Donation, PaymentMethod } from '../../api/types'
import { useCampaigns, useCommunity, useCommunityMutation } from '../../api/hooks'
import { Button, Card, Field, Input, SectionTitle, Select } from '../../components/ui'
import { toPoisha } from '../../lib/format'

const icons = { bkash: Smartphone, nagad: Smartphone, bank: Banknote, cash: Wallet }

function MethodCard({ m }: { m: PaymentMethod }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const Icon = icons[m.type]
  const copy = async () => {
    await navigator.clipboard?.writeText(m.account.replace(/\s|-/g, ''))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-500">{m.label}</p>
        <p className="font-semibold tabular-nums">{m.account}</p>
        {m.note && <p className="text-xs text-slate-500">{m.note}</p>}
      </div>
      {m.type !== 'cash' && (
        <Button variant="secondary" size="sm" onClick={copy} aria-label={`${t('common.copy')} ${m.label}`}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('common.copied') : t('common.copy')}
        </Button>
      )}
    </Card>
  )
}

export default function Donate() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const { data: community } = useCommunity()
  const { data: campaigns } = useCampaigns()
  const mutation = useCommunityMutation<Partial<Donation> & { txnRef?: string }>('/donations')
  const [form, setForm] = useState({ donorName: '', amount: '', campaignId: params.get('campaign') ?? '', method: 'bkash', txnRef: '', anonymous: false })
  const [done, setDone] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    await mutation.mutateAsync({
      donorName: form.donorName,
      amount: toPoisha(form.amount),
      campaignId: form.campaignId || undefined,
      fund: form.campaignId === 'c1' ? 'flood' : 'general',
      method: form.method as PaymentMethod['type'],
      txnRef: form.txnRef,
      anonymous: form.anonymous,
    })
    setDone(true)
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <SectionTitle title={t('donate.title')} subtitle={t('donate.subtitle')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-semibold">{t('donate.howTo')}</h2>
          {community?.paymentMethods.map((m) => <MethodCard key={m.id} m={m} />)}
        </section>
        <Card>
          <h2 className="mb-4 font-semibold">{t('donate.tellUs')}</h2>
          {done ? (
            <div className="rounded-xl bg-emerald-50 p-6 text-center text-emerald-800" role="status">
              <Check className="mx-auto mb-2" /> {t('donate.thanks')}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <Field label={t('common.amount') + ' (৳)'}>
                <Input type="number" min={1} required inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </Field>
              {community?.modules.campaigns && (
                <Field label={t('donate.campaign')}>
                  <Select value={form.campaignId} onChange={(e) => setForm({ ...form, campaignId: e.target.value })}>
                    <option value="">{t('donate.general')}</option>
                    {campaigns?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </Select>
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('common.method')}>
                  <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                    {community?.paymentMethods.map((m) => <option key={m.id} value={m.type}>{m.label}</option>)}
                  </Select>
                </Field>
                <Field label={t('donate.txn')}>
                  <Input value={form.txnRef} onChange={(e) => setForm({ ...form, txnRef: e.target.value })} />
                </Field>
              </div>
              <Field label={t('donate.yourName')}>
                <Input value={form.donorName} disabled={form.anonymous} onChange={(e) => setForm({ ...form, donorName: e.target.value })} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={form.anonymous} onChange={(e) => setForm({ ...form, anonymous: e.target.checked })} />
                {t('donate.anonymous')}
              </label>
              <Button type="submit" className="w-full" disabled={mutation.isPending}>{t('common.submit')}</Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
