import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { Session } from '../../api/types'
import { api, ApiError, DEMO } from '../../api/client'
import { useSiteConfig, useSlug } from '../../api/hooks'
import { useSession } from '../../lib/session'
import { Button, Card, Field, Input, Loading } from '../../components/ui'

/** Reset a forgotten password with a free 6-digit code by email. Without email, an admin sends a reset link instead. */
export default function Forgot() {
  const { t } = useTranslation()
  const slug = useSlug()
  const navigate = useNavigate()
  const { signIn } = useSession()
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const config = useSiteConfig()
  if (!DEMO && config.isLoading) return <Loading variant="card" />
  if (!DEMO && !config.data?.emailReset)
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <Card className="space-y-4 p-6 sm:p-8">
          <h1 className="text-2xl font-semibold">{t('forgot.title')}</h1>
          <p className="text-sm text-muted">{t('forgot.askAdmin')}</p>
          <Link to={`/c/${slug}/login`} className="inline-block text-sm text-brand hover:underline">{t('forgot.back')}</Link>
        </Card>
      </div>
    )

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  const sendCode = (e: React.FormEvent) => {
    e.preventDefault()
    run(async () => {
      await api(`/communities/${slug}/auth/forgot`, { method: 'POST', body: { email } })
      setStep('code')
    })
  }

  const reset = (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setError(t('invite.short'))
    run(async () => {
      const s = await api<Session & { accessToken?: string }>(`/communities/${slug}/auth/reset`, { method: 'POST', body: { email, code, password } })
      signIn(s)
      navigate(s.role === 'member' ? `/c/${slug}/me` : `/c/${slug}/admin`)
    })
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">{t('forgot.title')}</h1>
        {step === 'phone' ? (
          <form onSubmit={sendCode} className="mt-6 space-y-4">
            <p className="text-sm text-muted">{t('forgot.phoneHelp')}</p>
            <Field label={t('forgot.email')}><Input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{t('forgot.send')}</Button>
            <p className="rounded-lg bg-paper px-3 py-2 text-sm text-muted">{t('forgot.noEmail')}</p>
          </form>
        ) : (
          <form onSubmit={reset} className="mt-6 space-y-4">
            <p className="text-sm text-muted">{t('forgot.codeHelp', { email })}</p>
            {DEMO && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t('forgot.demoCode')}</p>}
            <Field label={t('forgot.code')}><Input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></Field>
            <Field label={t('forgot.newPassword')} hint={t('invite.rule')}>
              <Input required type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{t('forgot.save')}</Button>
          </form>
        )}
        <p className="mt-4 text-center text-sm"><Link to={`/c/${slug}/login`} className="text-brand hover:underline">{t('forgot.back')}</Link></p>
      </Card>
    </div>
  )
}
