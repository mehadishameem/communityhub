import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ShieldCheck, UserRound, Wallet } from 'lucide-react'
import type { RoleKey, Session } from '../../api/types'
import { api, ApiError } from '../../api/client'
import { useSlug } from '../../api/hooks'
import { useSession } from '../../lib/session'
import { Button, Card, Field, Input } from '../../components/ui'
import { cn } from '../../lib/cn'

const ROLES: { key: Exclude<RoleKey, 'owner'>; icon: typeof ShieldCheck }[] = [
  { key: 'admin', icon: ShieldCheck },
  { key: 'treasurer', icon: Wallet },
  { key: 'member', icon: UserRound },
]

const DEMO: Record<Exclude<RoleKey, 'owner'>, string> = { admin: '01700-000001', treasurer: '01700-000002', member: '01900-103655' }

export default function Login() {
  const { t } = useTranslation()
  const slug = useSlug()
  const navigate = useNavigate()
  const { session, signIn, signOut } = useSession()
  const [role, setRole] = useState<Exclude<RoleKey, 'owner'>>('admin')
  const [phone, setPhone] = useState(DEMO.admin)
  const [password, setPassword] = useState('demo-password')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pickRole = (r: Exclude<RoleKey, 'owner'>) => {
    setRole(r)
    setPhone(DEMO[r])
    setPassword('demo-password')
    setError(null)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const s = await api<Session>(`/communities/${slug}/auth/login`, { method: 'POST', body: { phone, password } })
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
            <Button variant="secondary" onClick={signOut}>{t('login.switch')}</Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">{t('login.title')}</h1>
        <p className="mt-1 text-sm text-muted">{t('login.subtitle')}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label={t('login.phoneOrEmail')}>
            <Input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="username" />
          </Field>
          <Field label={t('login.password')}>
            <Input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </Field>
          <fieldset>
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
          </fieldset>
          {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{t('login.title')}</Button>
          <p className="text-center text-sm"><Link to={`/c/${slug}/forgot`} className="text-brand hover:underline">{t('login.forgot')}</Link></p>
        </form>
      </Card>
    </div>
  )
}
