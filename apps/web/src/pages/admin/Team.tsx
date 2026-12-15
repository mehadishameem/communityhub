import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Crown, KeyRound, Link2, MessageCircle, Plus, Trash2, UserCog } from 'lucide-react'
import type { RoleKey, TeamMember } from '../../api/types'
import { api, ApiError } from '../../api/client'
import { useSlug, useTeam } from '../../api/hooks'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Field, Input, Loading, Modal, SectionTitle, Select, Toast } from '../../components/ui'
import { date } from '../../lib/format'

type Role = Exclude<RoleKey, 'owner' | 'member'>

const inviteLink = (slug: string, token?: string) => `${window.location.origin}/c/${slug}/invite/${token ?? ''}`
/** Opens WhatsApp with the message ready to send: free, and most people already use it. */
const whatsapp = (phone: string, text: string) => {
  const d = phone.replace(/\D/g, '')
  return `https://wa.me/${d.startsWith('88') ? d : `88${d}`}?text=${encodeURIComponent(text)}`
}

export default function Team() {
  const { t } = useTranslation()
  const slug = useSlug()
  const qc = useQueryClient()
  const { data, isLoading } = useTeam()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', email: '', role: 'treasurer' as Role })
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<TeamMember | null>(null)
  const [kind, setKind] = useState<'invite' | 'reset'>('invite')
  const [copied, setCopied] = useState(false)
  const [removing, setRemoving] = useState<TeamMember | null>(null)

  const call = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: unknown }) =>
      api<TeamMember>(`/communities/${slug}/team${path}`, { method, body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug, 'team'] })
    },
  })

  if (isLoading) return <Loading />
  const team = data ?? []

  const invite = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const person = await call.mutateAsync({ path: '', method: 'POST', body: form })
      setKind('invite')
      setSent(person)
      setForm({ name: '', phone: '', email: '', role: 'treasurer' })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }

  const copy = async (text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const closeInvite = () => {
    setOpen(false)
    setSent(null)
    setError(null)
  }

  return (
    <>
      <SectionTitle
        title={t('team.title')}
        subtitle={t('team.subtitle')}
        action={<Button onClick={() => setOpen(true)}><Plus size={16} /> {t('team.invite')}</Button>}
      />

      <Card className="divide-y divide-line/70 p-0">
        {team.map((p) => (
          // On phones: who they are on top, the controls on their own line below.
          <div key={p.id} className="space-y-3 px-5 py-4 sm:flex sm:items-center sm:gap-3 sm:space-y-0">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                {p.role === 'owner' ? <Crown size={18} /> : <UserCog size={18} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  <span>{p.name}</span>
                  {p.status === 'invited' && <Badge tone="amber">{t('team.waiting')}</Badge>}
                  {p.role === 'owner' && <Badge tone="brand">{t('team.roles.owner')}</Badge>}
                </p>
                <p className="text-xs text-muted">
                  {p.phone} · {p.status === 'invited' ? t('team.invitedOn', { date: date(p.invitedAt!) }) : p.lastLoginAt ? t('team.lastSeen', { date: date(p.lastLoginAt) }) : ''}
                </p>
              </div>
            </div>
            {p.role !== 'owner' && (
              <div className="flex shrink-0 items-center gap-2 pl-[3.25rem] sm:pl-0">
                <div className="w-36">
                  <Select
                    aria-label={t('team.roleFor', { name: p.name })}
                    value={p.role}
                    onChange={async (e) => {
                      await call.mutateAsync({ path: `/${p.id}`, method: 'PATCH', body: { role: e.target.value } })
                      toast.show(t('team.roleChanged'))
                    }}
                  >
                    <option value="admin">{t('team.roles.admin')}</option>
                    <option value="treasurer">{t('team.roles.treasurer')}</option>
                  </Select>
                </div>
                {p.status === 'invited' ? (
                  <Button variant="ghost" size="sm" onClick={() => { setKind('invite'); setSent(p) }} aria-label={t('team.showLink')} title={t('team.showLink')}>
                    <Link2 size={16} />
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" aria-label={t('team.resetFor', { name: p.name })} title={t('team.resetFor', { name: p.name })} onClick={async () => {
                    const r = await call.mutateAsync({ path: `/${p.id}/reset-link`, method: 'POST' })
                    setKind('reset')
                    setSent(r)
                  }}>
                    <KeyRound size={16} />
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => setRemoving(p)} aria-label={t('team.remove', { name: p.name })}>
                  <Trash2 size={16} />
                </Button>
              </div>
            )}
          </div>
        ))}
      </Card>

      <Card className="mt-6">
        <h2 className="mb-3 font-semibold">{t('team.whoCan')}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {(['owner', 'admin', 'treasurer'] as const).map((r) => (
            <div key={r} className="rounded-xl bg-paper p-4">
              <p className="font-medium">{t(`team.roles.${r}`)}</p>
              <p className="mt-1 text-sm text-muted">{t(`team.can.${r}`)}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">{t('team.membersNote')}</p>
      </Card>

      <Modal open={open || !!sent} onClose={closeInvite} title={sent ? t(kind === 'reset' ? 'team.resetTitle' : 'team.sentTitle') : t('team.invite')}>
        {sent ? (
          <div className="space-y-4">
            <p className="text-sm">{t(kind === 'reset' ? 'team.resetBody' : 'team.sentBody', { name: sent.name })}</p>
            <a
              href={whatsapp(sent.phone, t(kind === 'reset' ? 'team.waReset' : 'team.waInvite', { name: sent.name, link: inviteLink(slug, sent.inviteToken) }))}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 py-3 font-semibold text-white hover:brightness-95"
            >
              <MessageCircle size={18} /> {t('team.whatsapp', { phone: sent.phone })}
            </a>
            <div className="flex items-center gap-2 rounded-xl bg-paper p-3 text-xs">
              <code className="min-w-0 flex-1 break-all">{inviteLink(slug, sent.inviteToken)}</code>
              <Button variant="secondary" size="sm" onClick={() => copy(inviteLink(slug, sent.inviteToken))}>
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('team.copied') : t('team.copy')}
              </Button>
            </div>
            <p className="text-xs text-muted">{t('team.linkNote')}</p>
            {kind === 'invite' && (
              <Button variant="secondary" className="w-full" onClick={async () => {
                const p = await call.mutateAsync({ path: `/${sent.id}/resend`, method: 'POST' })
                setSent(p)
                toast.show(t('team.resent'))
              }}>{t('team.resend')}</Button>
            )}
          </div>
        ) : (
          <form onSubmit={invite} className="space-y-4">
            <Field label={t('common.name')}><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label={t('common.phone')} hint={t('team.phoneHint')}>
              <Input required inputMode="tel" placeholder="01XXX-XXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label={`${t('team.email')} (${t('common.optional')})`} hint={t('team.emailHint')}>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t('team.role')}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['treasurer', 'admin'] as const).map((r) => (
                  <label key={r} className={`cursor-pointer rounded-xl p-3 ring-1 ${form.role === r ? 'bg-brand-soft ring-brand' : 'ring-line'}`}>
                    <input type="radio" name="role" className="sr-only" checked={form.role === r} onChange={() => setForm({ ...form, role: r })} />
                    <span className="block text-sm font-medium">{t(`team.roles.${r}`)}</span>
                    <span className="block text-xs text-muted">{t(`team.can.${r}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={call.isPending}>{t('team.send')}</Button>
          </form>
        )}
      </Modal>

      <Modal open={!!removing} onClose={() => setRemoving(null)} title={t('team.removeTitle')}>
        <p className="text-sm">{t('team.removeBody', { name: removing?.name })}</p>
        <div className="mt-4 flex gap-2">
          <Button variant="danger" onClick={async () => {
            await call.mutateAsync({ path: `/${removing!.id}`, method: 'DELETE' })
            setRemoving(null)
            toast.show(t('team.removed'))
          }}>{t('team.removeConfirm')}</Button>
          <Button variant="secondary" onClick={() => setRemoving(null)}>{t('common.cancel')}</Button>
        </div>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
