import { todayBD } from '../../lib/validate'
import { useState } from 'react'
import { MethodSelect } from '../../components/MethodSelect'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Banknote, Check, Copy, Smartphone, Wallet } from 'lucide-react'
import type { Member, Pledge } from '../../api/types'
import { PurposeSelect } from '../../components/PurposeSelect'
import { Tabs } from '../../components/Tabs'
import { money } from '../../lib/format'
import type { Donation, PaymentMethod } from '../../api/types'
import { useCampaigns, useCommunity, useCommunityMutation } from '../../api/hooks'
import { Button, Card, Field, Input, SectionTitle, Select } from '../../components/ui'
import { toPoisha } from '../../lib/format'

const icons = { mobile: Smartphone, bkash: Smartphone, nagad: Smartphone, bank: Banknote, cash: Wallet }

/** A known service's logo, recognised from the account's name (bKash, Islami Bank). */
const logoFor = (m: PaymentMethod) => {
  const name = m.label.toLowerCase()
  if (/bkash|বিকাশ/.test(name) || m.type === 'bkash') return '/pay/bkash.png'
  if (/islami\s*bank|ইসলামী ব্যাংক/.test(name)) return '/pay/islami-bank.png'
  return undefined
}

function MethodCard({ m }: { m: PaymentMethod }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const Icon = icons[m.type]
  const logo = logoFor(m)
  const copy = async () => {
    await navigator.clipboard?.writeText(m.account.replace(/\s|-/g, ''))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      {logo ? (
        <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 ring-1 ring-line"><img src={logo} alt="" className="max-h-full max-w-full object-contain" /></span>
      ) : (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"><Icon size={20} /></span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{m.label}</p>
        <p className="font-semibold tabular-nums">{m.account}</p>
        {m.note && <p className="text-xs text-muted">{m.note}</p>}
      </div>
      {m.type !== 'cash' && (
        <Button variant="secondary" size="sm" onClick={copy} aria-label={`${t('common.copy')} ${m.label}`}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('common.copied') : t('common.copy')}
        </Button>
      )}
    </Card>
  )
}

function JoinForm() {
  const { t } = useTranslation()
  const { data: community } = useCommunity()
  const apply = useCommunityMutation<Partial<Member>>('/members')
  const [form, setForm] = useState({ name: '', phone: '', village: '', bloodGroup: '' })
  const [done, setDone] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    await apply.mutateAsync({ ...form, type: 'permanent', status: 'pending' })
    setDone(true)
  }
  if (done)
    return (
      <div className="rounded-xl bg-brand-soft p-8 text-center text-brand-ink" role="status">
        <Check className="mx-auto mb-2" /> {t('donate.joinThanks')}
      </div>
    )
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-muted">{t('donate.joinIntro', { amount: money(community?.monthlyDue ?? 0) })}</p>
      <Field label={t('common.name')}><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
      <Field label={t('common.phone')}><Input required inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('donate.village')}><Input value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} /></Field>
        <Field label={`${t('members.blood')} (${t('common.optional')})`}>
          <Select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
            <option value="">—</option>
            {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => <option key={b}>{b}</option>)}
          </Select>
        </Field>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={apply.isPending}>{t('donate.joinSubmit')}</Button>
    </form>
  )
}

export default function Donate() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'join' ? 'join' : 'once'
  const { data: community } = useCommunity()
  const { data: campaigns } = useCampaigns()
  const mutation = useCommunityMutation<Partial<Donation> & { txnRef?: string }>('/donations')
  const pledge = useCommunityMutation<Partial<Pledge>>('/pledges')
  const [later, setLater] = useState(false)
  const [phone, setPhone] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [form, setForm] = useState({ donorName: '', amount: '', campaignId: params.get('campaign') ?? '', fund: 'general', method: 'mobile', txnRef: '', anonymous: false })
  const [done, setDone] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (later) {
      await pledge.mutateAsync({
        donorName: form.donorName,
        phone,
        amount: toPoisha(form.amount),
        campaignId: form.campaignId || undefined,
        fund: form.campaignId ? campaigns?.find((c) => c.id === form.campaignId)?.fund ?? 'general' : form.fund,
        dueDate: dueDate || undefined,
      })
      setDone(true)
      return
    }
    await mutation.mutateAsync({
      donorName: form.donorName,
      amount: toPoisha(form.amount),
      campaignId: form.campaignId || undefined,
      fund: form.campaignId ? campaigns?.find((c) => c.id === form.campaignId)?.fund ?? 'general' : form.fund,
      method: form.method as PaymentMethod['type'],
      txnRef: form.txnRef,
      anonymous: form.anonymous,
    })
    setDone(true)
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <SectionTitle title={t('donate.title')} subtitle={t('donate.subtitle')} />
      {community?.modules.dues && (
        <div className="mb-8">
          <Tabs
            value={tab}
            onChange={(v) => setParams(v === 'join' ? { tab: 'join' } : {})}
            items={[{ value: 'once', label: t('donate.onceTab') }, { value: 'join', label: t('donate.joinTab') }]}
          />
        </div>
      )}
      {tab === 'join' ? (
        <Card className="mx-auto max-w-xl p-6 sm:p-8"><JoinForm /></Card>
      ) : (
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-semibold">{t('donate.howTo')}</h2>
          {community?.paymentMethods.map((m) => <MethodCard key={m.id} m={m} />)}
        </section>
        <Card>
          <h2 className="mb-4 font-semibold">{t('donate.tellUs')}</h2>
          {done ? (
            <div className="rounded-xl bg-brand-soft p-6 text-center text-brand" role="status">
              <Check className="mx-auto mb-2" /> {later ? t('donate.pledgeThanks') : t('donate.thanks')}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <Tabs
                value={later ? 'later' : 'now'}
                onChange={(v) => setLater(v === 'later')}
                items={[{ value: 'now', label: t('donate.payNow') }, { value: 'later', label: t('donate.payLater') }]}
              />
              <Field label={t('common.amount') + ' (৳)'}>
                <Input type="number" min={1} required inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </Field>
              <PurposeSelect label={t('donate.campaign')} value={form} onChange={(p) => setForm({ ...form, ...p })} />
              {later ? (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('common.phone')}>
                    <Input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </Field>
                  <Field label={t('pledges.dueDate')}>
                    <Input type="date" min={todayBD()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                  </Field>
                </div>
              ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <MethodSelect value={form.method} onChange={(m) => setForm({ ...form, method: m })} />
                <Field label={t('donate.txn')}>
                  <Input value={form.txnRef} onChange={(e) => setForm({ ...form, txnRef: e.target.value })} />
                </Field>
              </div>
              )}
              <Field label={t('donate.yourName')}>
                <Input required={later} value={form.donorName} disabled={form.anonymous && !later} onChange={(e) => setForm({ ...form, donorName: e.target.value })} />
              </Field>
              {!later && <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-brand" checked={form.anonymous} onChange={(e) => setForm({ ...form, anonymous: e.target.checked })} />
                {t('donate.anonymous')}
              </label>}
              <Button type="submit" className="w-full" disabled={mutation.isPending || pledge.isPending}>{t('common.submit')}</Button>
            </form>
          )}
        </Card>
      </div>
      )}
    </div>
  )
}
