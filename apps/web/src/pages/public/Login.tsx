import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ShieldCheck, UserRound, Wallet } from 'lucide-react'
import type { RoleKey, Session } from '../../api/types'
import { api, ApiError, DEMO } from '../../api/client'
import { useSiteConfig, useSlug } from '../../api/hooks'
import { GoogleButton, loadScript as loadGoogle } from '../../components/GoogleButton'
import { useSession } from '../../lib/session'
import { Button, Card, Field, Input } from '../../components/ui'
import { cn } from '../../lib/cn'

const ROLES: { key: Exclude<RoleKey, 'owner'>; icon: typeof ShieldCheck }[] = [
  { key: 'admin', icon: ShieldCheck },
  { key: 'treasurer', icon: Wallet },
  { key: 'member', icon: UserRound },
]

/** Sample accounts, demo mode only. */
const SAMPLE: Record<Exclude<RoleKey, 'owner'>, string> = { admin: '01700-000001', treasurer: '01700-000002', member: '01900-103655' }

export default function Login() {
  const { t } = useTranslation()
  const slug = useSlug()
  const navigate = useNavigate()
  const { session: anySession, signIn, signOut } = useSession()
  // A login to another community doesn't count here: logging in replaces it.
  const session = anySession && (!anySession.community || anySession.community === slug) ? anySession : null
  const [role, setRole] = useState<Exclude<RoleKey, 'owner'>>('admin')
  const [phone, setPhone] = useState(DEMO ? SAMPLE.admin : '')
  const [password, setPassword] = useState(DEMO ? 'demo-password' : '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pickRole = (r: Exclude<RoleKey, 'owner'>) => {
    setRole(r)
    setPhone(SAMPLE[r])
    setPassword('demo-password')
    setError(null)
  }

  const config = useSiteConfig()
  // A client id baked into the build shows the Google button at once, without waiting for the server.
  const googleClientId = DEMO ? undefined : (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || config.data?.googleClientId
  // Fetch Google's script while the server answers, instead of after.
  useEffect(() => {
    if (!DEMO) void loadGoogle().catch(() => {})
  }, [])
  const google = async (credential?: string) => {
    setError(null)
    setBusy(true)
    try {
      const s = await api<Session & { accessToken?: string }>(`/communities/${slug}/auth/google`, { method: 'POST', body: credential ? { credential } : undefined })
      signIn(s)
      navigate(s.role === 'member' ? `/c/${slug}/me` : `/c/${slug}/admin`)
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? err.message : t('common.error'))
      setBusy(false)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const s = await api<Session & { accessToken?: string }>(`/communities/${slug}/auth/login`, { method: 'POST', body: { phone, password } })
      signIn(s)
      navigate(s.role === 'member' ? `/c/${slug}/me` : `/c/${slug}/admin`)
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? t('login.wrong') : t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  if (session) {
    const dash = session.role === 'member' ? `/c/${slug}/me` : `/c/${slug}/admin`
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <Card className="space-y-4 p-6 text-center sm:p-8">
          <h1 className="text-2xl font-semibold">{t('login.already', { name: session.name, role: t(`login.roles.${session.role}`) })}</h1>
          <p className="text-sm text-muted">{t('login.alreadyHelp')}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={() => navigate(dash)}>{t('nav.dashboard')}</Button>
            <Button variant="secondary" onClick={signOut}>{t(DEMO ? 'login.switch' : 'login.logout')}</Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">{t('login.title')}</h1>
        <p className="mt-1 text-sm text-muted">{t(DEMO ? 'login.subtitle' : 'login.subtitleLive')}</p>
        {DEMO && (<>
        <button
          type="button"
          onClick={() => google()}
          disabled={busy}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-full bg-white px-4 py-3 font-medium ring-1 ring-line hover:bg-paper"
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
          {t('login.google')}
        </button>
        <p className="mt-2 text-center text-xs text-muted">{t('login.googleHelp')}</p>
        <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />{t('login.or')}<span className="h-px flex-1 bg-line" /></div>
        </>)}
        {googleClientId && (
          <div className="mt-6">
            <GoogleButton clientId={googleClientId} onCredential={(c) => google(c)} />
            <p className="mt-2 text-center text-xs text-muted">{t('login.googleHelpLive')}</p>
            <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />{t('login.or')}<span className="h-px flex-1 bg-line" /></div>
          </div>
        )}
        <form onSubmit={submit} className={cn('space-y-4', !DEMO && !googleClientId && 'mt-6')}>
          <Field label={t('login.phoneOrEmail')}>
            <Input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="username" />
          </Field>
          <Field label={t('login.password')}>
            <Input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </Field>
          {DEMO && <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">{t('login.asRole')}</legend>
            <div className="space-y-2">
              {ROLES.map((r) => (
                <label
                  key={r.key}
                  className={cn('flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1', role === r.key ? 'bg-brand-soft ring-brand' : 'ring-line hover:bg-paper')}
                >
                  <input type="radio" name="role" value={r.key} checked={role === r.key} onChange={() => pickRole(r.key)} className="sr-only" />
                  <r.icon size={20} className="text-brand" />
                  <span>
                    <span className="block text-sm font-medium">{t(`login.roles.${r.key}`)}</span>
                    <span className="block text-xs text-muted">{t(`login.roleHelp.${r.key}`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>}
          {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{t('login.title')}</Button>
          <p className="text-center text-sm"><Link to={`/c/${slug}/forgot`} className="text-brand hover:underline">{t('login.forgot')}</Link></p>
        </form>
      </Card>
    </div>
  )
}
