import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import type { RoleKey, Session } from '../../api/types'
import { api, ApiError } from '../../api/client'
import { useCommunity, useSlug } from '../../api/hooks'
import { useSession } from '../../lib/session'
import { useLocalName } from '../../components/common'
import { Button, Card, Field, Input, Loading } from '../../components/ui'

/** Where an invited admin or treasurer lands from the SMS link and sets their own password. */
export default function Invite() {
  const { t } = useTranslation()
  const slug = useSlug()
  const { token } = useParams()
  const navigate = useNavigate()
  const { signIn } = useSession()
  const { data: community } = useCommunity()
  const name = useLocalName(community)
  const invite = useQuery({
    queryKey: [slug, 'invite', token],
    queryFn: () => api<{ name: string; role: RoleKey; phone: string; reset?: boolean; existingAccount?: boolean }>(`/communities/${slug}/invites/${token}`),
    retry: false,
  })
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (invite.isLoading) return <Loading variant="card" />
  if (invite.isError || !invite.data)
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <Card className="p-6 text-center sm:p-8">
          <h1 className="text-xl font-semibold">{t('invite.expired')}</h1>
          <p className="mt-2 text-sm text-muted">{t('invite.expiredHelp')}</p>
        </Card>
      </div>
    )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const existing = !!invite.data?.existingAccount
    if (!existing && password.length < 8) return setError(t('invite.short'))
    if (!existing && password !== confirm) return setError(t('invite.mismatch'))
    setBusy(true)
    try {
      const s = await api<Session & { accessToken?: string }>(`/communities/${slug}/invites/${token}`, { method: 'POST', body: { password } })
      signIn(s)
      navigate(`/c/${slug}/admin`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand"><KeyRound size={20} /></span>
        <h1 className="text-2xl font-semibold">{t(invite.data.reset ? 'invite.resetTitle' : 'invite.title', { name: invite.data.name })}</h1>
        <p className="mt-1 text-sm text-muted">{invite.data.reset ? t('invite.resetSubtitle', { community: name }) : t('invite.subtitle', { community: name, role: t(`team.roles.${invite.data.role}`) })}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label={t('common.phone')}><Input value={invite.data.phone} disabled autoComplete="username" /></Field>
          {invite.data.existingAccount ? (
            <>
              <p className="text-sm text-muted">{t('invite.existing')}</p>
              <Field label={t('invite.existingPassword')}>
                <Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
            </>
          ) : (
            <>
              <Field label={t('invite.password')} hint={t('invite.rule')}>
                <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Field label={t('invite.confirm')}>
                <Input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </Field>
            </>
          )}
          {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{t(invite.data.existingAccount ? 'invite.join' : 'invite.submit')}</Button>
        </form>
      </Card>
    </div>
  )
}
