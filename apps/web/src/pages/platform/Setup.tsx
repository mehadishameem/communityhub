import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CheckCircle2, XCircle } from 'lucide-react'
import type { Community, Session } from '../../api/types'
import { api, ApiError } from '../../api/client'
import { seedCommunity } from '../../mocks/data'
import { useSession } from '../../lib/session'
import { Button, Card, Field, Input } from '../../components/ui'
import { LogoUpload } from '../../components/LogoUpload'
import { ModuleToggles } from '../../components/ModuleToggles'
import { cn } from '../../lib/cn'

/** Anyone can start a community. The creator becomes its owner; it goes public once approved. */
export default function Setup() {
  return <SetupWizard />
}

const toSlug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

/** Asks the server (after a short pause in typing) whether a web address is free. */
function useSlugCheck(slug: string) {
  const [quiet, setQuiet] = useState(slug)
  useEffect(() => {
    const id = setTimeout(() => setQuiet(slug), 350)
    return () => clearTimeout(id)
  }, [slug])
  return useQuery({
    queryKey: ['slug-check', quiet],
    queryFn: () => api<{ available: boolean; reason?: string }>(`/communities-check/${encodeURIComponent(quiet)}`),
    enabled: quiet.length >= 3 && quiet === slug,
    staleTime: 10_000,
  })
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
    slug: '', slugTouched: false, ownerName: '', login: '', email: '', password: '',
  })
  const slug = form.slugTouched ? form.slug : toSlug(form.nameEn)
  const check = useSlugCheck(slug)
  const create = useMutation({
    mutationFn: (body: Partial<Community> & { slug: string; owner: { name: string; login: string; email: string; password: string } }) =>
      api<{ community: { slug: string; status: string }; session: Session & { accessToken?: string } }>('/communities', { method: 'POST', body }),
    onSuccess: ({ community, session }) => {
      qc.clear()
      signIn({ ...session, community: community.slug })
      navigate(`/c/${community.slug}/admin`)
    },
  })
  const steps = [t('platform.basics'), t('platform.look'), t('platform.modules'), t('platform.duesStep'), t('platform.payStep'), t('platform.accountStep')]
  const initials = form.logoText || form.nameEn.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase() || 'C'

  const finish = () =>
    create.mutate({
      slug,
      owner: { name: form.ownerName, login: form.login, email: form.email, password: form.password },
      name: { en: form.nameEn, bn: form.nameBn },
      contact: { phones: [], email: form.email, hours: '', address: form.address },
      brand: form.brand,
      accent: form.accent,
      logoText: initials,
      logoUrl: form.logoUrl,
      modules: form.modules,
      monthlyDue: Math.round(Number(form.monthlyDue) * 100),
      paymentMethods: [
        ...(form.bkash ? [{ id: 'pm1', type: 'mobile' as const, label: 'bKash', account: form.bkash }] : []),
        ...(form.bankAccount ? [{ id: 'pm2', type: 'bank' as const, label: form.bankName || 'Bank', account: form.bankAccount }] : []),
        { id: 'pm3', type: 'cash' as const, label: 'Cash', account: 'Pay the treasurer in person' },
      ],
    })

  const canNext = step !== 0 || (form.nameEn.trim().length > 1 && check.data?.available === true && !check.isFetching)
  const canFinish = form.ownerName.trim().length > 1 && form.login.trim().length > 3 && form.password.length >= 10
  const err = create.error instanceof ApiError ? create.error : null
  const origin = typeof window !== 'undefined' ? window.location.origin : ''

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
              <Field label={t('platform.address')}><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
              <Field label={t('platform.link')} hint={t('platform.linkHelp', { url: `${origin}/c/${slug || '…'}` })} error={check.data && !check.data.available ? check.data.reason : undefined}>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-sm text-muted">/c/</span>
                  <Input value={slug} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="rupganj-youth"
                    onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''), slugTouched: true })} />
                  {slug.length >= 3 && (check.isFetching ? <span className="shrink-0 text-xs text-muted">{t('platform.linkChecking')}</span>
                    : check.data?.available ? <CheckCircle2 size={18} className="shrink-0 text-green-600" aria-label={t('platform.linkFree')} />
                    : check.data ? <XCircle size={18} className="shrink-0 text-red-600" /> : null)}
                </div>
              </Field>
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
          {step === 5 && (
            <>
              <p className="text-sm text-muted">{t('platform.accountHelp')}</p>
              <Field label={t('platform.yourName')} error={err?.fields?.name ? err.message : undefined}><Input autoComplete="name" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} /></Field>
              <Field label={t('platform.phoneOrEmail')} error={err?.fields?.login ? err.message : undefined}><Input autoComplete="username" inputMode="email" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
              <Field label={t('platform.email')} error={err?.fields?.email ? err.message : undefined}><Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label={t('platform.password')} hint={t('platform.passwordHelp')} error={err?.fields?.password ? err.message : undefined}><Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
              <p className="rounded-xl bg-paper-2 p-3 text-xs text-muted">{t('platform.approvalNote')}</p>
              {create.error && !err?.fields && <p className="text-sm text-red-600" role="alert">{create.error.message}</p>}
              {err?.fields?.slug && <p className="text-sm text-red-600" role="alert">{err.message}</p>}
            </>
          )}
        </Card>

        <div className="mt-6 flex justify-between">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>{t('common.back')}</Button>
          {step < steps.length - 1 ? (
            <Button disabled={!canNext} onClick={() => setStep(step + 1)}>{t('common.next')}</Button>
          ) : (
            <Button onClick={finish} disabled={create.isPending || !canFinish}><Check size={16} /> {t('platform.done')}</Button>
          )}
        </div>
      </div>
    </div>
  )
}
