import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, DEMO } from '../../api/client'
import { Button, Card, Field, Input, Loading, SectionTitle, Toast } from '../../components/ui'

interface Me { userId: string; name: string; phone?: string; email?: string }

/** My own account: name, email (for Google sign-in and reset codes), and password. */
export default function Account() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/auth/me'), enabled: !DEMO })
  const [form, setForm] = useState({ name: '', email: '' })
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' })
  const [toast, setToastRaw] = useState<string | null>(null)
  const say = (m: string) => {
    setToastRaw(m)
    setTimeout(() => setToastRaw(null), 3000)
  }
  useEffect(() => {
    if (me.data) setForm({ name: me.data.name, email: me.data.email ?? '' })
  }, [me.data])
  const save = useMutation({
    mutationFn: () => api<Me>('/auth/me', { method: 'PATCH', body: form }),
    onSuccess: (d) => {
      qc.setQueryData(['me'], d)
      say(t('common.saved'))
    },
  })
  const change = useMutation({
    mutationFn: () => api('/auth/password', { method: 'POST', body: pw }),
    onSuccess: () => {
      setPw({ currentPassword: '', newPassword: '' })
      say(t('account.passwordChanged'))
    },
  })
  const fieldErr = (e: unknown, f: string) => (e instanceof ApiError && e.fields?.[f] ? e.message : undefined)

  if (DEMO) return <Card><p className="text-sm text-muted">{t('account.demo')}</p></Card>
  if (me.isLoading || !me.data) return <Loading variant="card" />
  return (
    <div className="space-y-6">
      <SectionTitle title={t('account.title')} subtitle={me.data.phone ?? undefined} />
      <Card>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <Field label={t('platform.yourName')} error={fieldErr(save.error, 'name')}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t('account.email')} hint={t('account.emailHelp')} error={fieldErr(save.error, 'email')}>
            <Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          {save.error && !(save.error instanceof ApiError && save.error.fields) && <p className="text-sm text-red-600">{save.error.message}</p>}
          <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
        </form>
      </Card>
      <Card>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); change.mutate() }}>
          <h2 className="font-semibold">{t('account.changePassword')}</h2>
          <Field label={t('account.current')} error={fieldErr(change.error, 'currentPassword')}><Input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label={t('account.new')} hint={t('account.newHelp')} error={fieldErr(change.error, 'newPassword')}><Input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          <Button type="submit" disabled={change.isPending || !pw.currentPassword || !pw.newPassword}>{t('account.changePassword')}</Button>
        </form>
      </Card>
      <Toast message={toast} />
    </div>
  )
}
