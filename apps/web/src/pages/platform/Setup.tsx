import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import type { Community } from '../../api/types'
import { api, DEMO } from '../../api/client'
import { seedCommunity } from '../../mocks/data'
import { useSession } from '../../lib/session'
import { Button, Card, Field, Input } from '../../components/ui'
import { LogoUpload } from '../../components/LogoUpload'
import { ModuleToggles } from '../../components/ModuleToggles'
import { cn } from '../../lib/cn'

export default function Setup() {
  return DEMO ? <SetupWizard /> : <SetupClosed />
}

/** On the live site, new communities are set up by hand for now. */
function SetupClosed() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card className="space-y-4 p-6 text-center sm:p-8">
        <h1 className="text-2xl font-semibold">{t('platform.wizard')}</h1>
        <p className="text-sm text-muted">{t('platform.closed')}</p>
        <Link to="/" className="inline-block text-sm text-brand hover:underline">CommunityHub</Link>
      </Card>
    </div>
  )
}

function SetupWizard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { signIn } = useSession()
  const base = seedCommunity()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    nameEn: '', nameBn: '', address: '', brand: '#1d4ed8', accent: '#f59e0b', logoText: '', logoUrl: undefined as string | undefined,
    modules: base.modules, monthlyDue: '200', bkash: '', bankName: '', bankAccount: '',
  })
  const create = useMutation({
    mutationFn: (body: Partial<Community>) => api<Community>('/communities', { method: 'POST', body }),
    onSuccess: (c) => {
      qc.invalidateQueries()
      signIn({ name: 'Owner', role: 'owner' })
      navigate(`/c/${c.slug}/admin`)
    },
  })
  const steps = [t('platform.basics'), t('platform.look'), t('platform.modules'), t('platform.duesStep'), t('platform.payStep')]
  const initials = form.logoText || form.nameEn.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase() || 'C'

  const finish = () =>
    create.mutate({
      name: { en: form.nameEn, bn: form.nameBn },
      contact: { ...base.contact, address: form.address || base.contact.address },
      brand: form.brand,
      accent: form.accent,
      logoText: initials,
      logoUrl: form.logoUrl,
      modules: form.modules,
      monthlyDue: Math.round(Number(form.monthlyDue) * 100),
      paymentMethods: [
        ...(form.bkash ? [{ id: 'pm1', type: 'bkash' as const, label: 'bKash', account: form.bkash }] : []),
        ...(form.bankAccount ? [{ id: 'pm2', type: 'bank' as const, label: form.bankName || 'Bank', account: form.bankAccount }] : []),
        { id: 'pm3', type: 'cash' as const, label: 'Cash', account: 'Pay the treasurer in person' },
      ],
    })

  const canNext = step !== 0 || form.nameEn.trim().length > 1

  return (
    <div className="min-h-screen bg-paper px-4 py-10">
      <div className="mx-auto max-w-xl">
        <Link to="/" className="text-lg font-bold tracking-tight">Community<span className="text-brand">Hub</span></Link>
        <h1 className="mt-6 text-2xl font-semibold">{t('platform.wizard')}</h1>
        <p className="text-sm text-muted">{t('platform.step', { n: step + 1, total: steps.length })} · {steps[step]}</p>
        <ol className="mt-4 flex gap-1.5" aria-hidden>
          {steps.map((s, i) => <li key={s} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-brand' : 'bg-line')} />)}
        </ol>

        <Card className="mt-6 space-y-4 p-6">
          {step === 0 && (
            <>
              <Field label={t('settings.nameEn')}><Input autoFocus value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} placeholder="Rupganj Youth Society" /></Field>
              <Field label={t('settings.nameBn')}><Input value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} placeholder="রূপগঞ্জ যুব সমাজ" /></Field>
              <Field label="Address"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            </>
          )}
          {step === 1 && (
            <>
              <Field label={t('settings.logo')}>
                <LogoUpload value={form.logoUrl} fallback={initials} brand={form.brand} onChange={(logoUrl) => setForm({ ...form, logoUrl })} />
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label={t('settings.logoText')}><Input maxLength={4} value={form.logoText} placeholder={initials} onChange={(e) => setForm({ ...form, logoText: e.target.value.toUpperCase() })} /></Field>
                <Field label={t('settings.brand')}><input type="color" aria-label={t('settings.brand')} value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="h-11 w-full rounded-xl" /></Field>
                <Field label={t('settings.accent')}><input type="color" aria-label={t('settings.accent')} value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} className="h-11 w-full rounded-xl" /></Field>
              </div>
              <div className="overflow-hidden rounded-xl ring-1 ring-line">
                <div className="flex items-center gap-2 p-4 text-white" style={{ background: form.brand }}>
                  {form.logoUrl ? <img src={form.logoUrl} alt="" className="h-9 w-9 rounded-lg bg-white object-contain" /> : <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-xs font-bold" style={{ color: form.brand }}>{initials}</span>}
                  <span className="font-semibold">{form.nameEn || 'Your community'}</span>
                </div>
                <div className="p-4">
                  <span className="inline-block rounded-lg px-4 py-2 text-sm font-semibold" style={{ background: form.accent }}>{t('home.donateCta')}</span>
                </div>
              </div>
            </>
          )}
          {step === 2 && <ModuleToggles value={form.modules} onChange={(modules) => setForm({ ...form, modules })} />}
          {step === 3 && (
            <Field label={t('settings.dues')}><Input type="number" min={0} value={form.monthlyDue} onChange={(e) => setForm({ ...form, monthlyDue: e.target.value })} /></Field>
          )}
          {step === 4 && (
            <>
              <Field label="bKash"><Input inputMode="tel" value={form.bkash} onChange={(e) => setForm({ ...form, bkash: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Bank"><Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></Field>
                <Field label="Account"><Input value={form.bankAccount} onChange={(e) => setForm({ ...form, bankAccount: e.target.value })} /></Field>
              </div>
            </>
          )}
        </Card>

        <div className="mt-6 flex justify-between">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>{t('common.back')}</Button>
          {step < steps.length - 1 ? (
            <Button disabled={!canNext} onClick={() => setStep(step + 1)}>{t('common.next')}</Button>
          ) : (
            <Button onClick={finish} disabled={create.isPending}><Check size={16} /> {t('platform.done')}</Button>
          )}
        </div>
      </div>
    </div>
  )
}
