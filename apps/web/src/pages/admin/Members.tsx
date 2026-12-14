import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Pencil, Phone, Search, Trash2, UserPlus, X } from 'lucide-react'
import { useSession } from '../../lib/session'
import type { Member } from '../../api/types'
import { useCommunityMutation, useMembers, useSlug } from '../../api/hooks'
import { api, ApiError } from '../../api/client'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Field, Input, Loading, Modal, SectionTitle, Select, Toast } from '../../components/ui'
import { Tabs } from '../../components/Tabs'
import { date, num } from '../../lib/format'

type Filter = 'all' | 'permanent' | 'supporter'
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']

export default function Members() {
  const { t } = useTranslation()
  const slug = useSlug()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const { data, isLoading } = useMembers()
  const add = useCommunityMutation<Partial<Member>>('/members')
  const accept = useMutation({
    mutationFn: (id: string) => api<Member>(`/communities/${slug}/members/${id}`, { method: 'PATCH', body: { status: 'active' } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
  const [q, setQ] = useState('')
  const [blood, setBlood] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const blank = { name: '', phone: '', village: '', bloodGroup: '', type: 'permanent' as Member['type'], status: 'active' as Member['status'] }
  const [form, setForm] = useState(blank)
  /** The member being edited, or null when adding a new one. */
  const [editing, setEditing] = useState<Member | null>(null)
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<Member> }) => api<Member>(`/communities/${slug}/members/${id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()
  // Only the community's creator can delete a member for good; everyone else can make them inactive.
  const { session } = useSession()
  const isOwner = session?.role === 'owner'
  const [removing, setRemoving] = useState<Member | null>(null)
  const remove = useMutation({
    mutationFn: (id: string) => api<unknown>(`/communities/${slug}/members/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
  // Turning down a membership application. Anyone who can approve one can deny one.
  const deny = useMutation({
    mutationFn: (id: string) => api<unknown>(`/communities/${slug}/members/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
  const confirmRemove = () => {
    if (!removing) return
    remove.mutate(removing.id, {
      onSuccess: () => { setRemoving(null); toast.show(t('members.deleted')) },
      onError: (err) => { setRemoving(null); toast.show(err instanceof ApiError ? err.message : t('common.error')) },
    })
  }
  const open = params.get('new') === '1' || !!editing
  const close = () => {
    setEditing(null)
    setForm(blank)
    setError(null)
    if (params.get('new')) setParams({})
  }
  const startEdit = (m: Member) => {
    setForm({ name: m.name, phone: m.phone ?? '', village: m.village ?? '', bloodGroup: m.bloodGroup ?? '', type: m.type, status: m.status })
    setError(null)
    setEditing(m)
  }

  if (isLoading) return <Loading label={t('common.loading')} />
  const pending = (data ?? []).filter((m) => m.status === 'pending')
  const list = (data ?? []).filter(
    (m) =>
      m.status !== 'pending' &&
      (filter === 'all' || m.type === filter) &&
      m.name.toLowerCase().includes(q.toLowerCase()) &&
      (!blood || m.bloodGroup === blood),
  )
  const count = (f: Filter) => (data ?? []).filter((m) => m.status !== 'pending' && (f === 'all' || m.type === f)).length

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, body: form })
        close()
        toast.show(t('members.saved'))
        return
      }
      const { status: _status, ...fields } = form
      void _status
      await add.mutateAsync(fields)
      close()
      toast.show(t('members.added'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }

  return (
    <>
      <SectionTitle
        title={t('members.title')}
        subtitle={t('members.count', { n: num(count('all')) })}
        action={<Button onClick={() => setParams({ new: '1' })}><UserPlus size={16} /> {t('members.add')}</Button>}
      />

      {pending.length > 0 && (
        <Card className="mb-6 border-accent/40 bg-accent-soft">
          <h2 className="mb-3 font-display text-lg font-semibold">{t('dash.applications')} ({num(pending.length)})</h2>
          <ul className="divide-y divide-accent/15">
            {pending.map((m) => (
              <li key={m.id} className="space-y-2 py-3 sm:flex sm:items-center sm:gap-3 sm:space-y-0">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{m.name}</p>
                  <p className="break-words text-sm text-muted">{[m.village, t('members.applied', { date: date(m.joinedAt) })].filter(Boolean).join(' · ')}</p>
                  {m.phone && <a href={`tel:${m.phone}`} className="mt-1 inline-flex items-center gap-1.5 text-sm text-ink sm:hidden"><Phone size={14} /> {m.phone}</a>}
                </div>
                {m.phone && <a href={`tel:${m.phone}`} className="hidden shrink-0 items-center gap-1.5 text-sm text-ink sm:inline-flex"><Phone size={14} /> {m.phone}</a>}
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" className="flex-1 sm:flex-none" disabled={accept.isPending} onClick={() => accept.mutate(m.id, { onSuccess: () => toast.show(t('members.added')) })}>
                    <Check size={14} /> {t('members.approveApp')}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    className="flex-1 sm:flex-none"
                    busy={deny.isPending && deny.variables === m.id}
                    disabled={deny.isPending}
                    onClick={() => deny.mutate(m.id, { onSuccess: () => toast.show(t('members.denied')), onError: (err) => toast.show(err instanceof ApiError ? err.message : t('common.error')) })}
                  >
                    <X size={14} /> {t('members.deny')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'all', label: `${t('common.all')} (${num(count('all'))})` },
            { value: 'permanent', label: `${t('members.permanent')} (${num(count('permanent'))})` },
            { value: 'supporter', label: `${t('members.supporter')} (${num(count('supporter'))})` },
          ]}
        />
        <div className="relative min-w-52 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted/70" />
          <Input className="pl-9" placeholder={t('contributions.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="w-40">
          <Select aria-label={t('members.blood')} value={blood} onChange={(e) => setBlood(e.target.value)}>
            <option value="">{t('members.blood')}</option>
            {BLOOD.map((b) => <option key={b}>{b}</option>)}
          </Select>
        </div>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-4 py-3 font-medium">{t('common.name')}</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">{t('common.phone')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">{t('members.village')}</th>
              <th className="px-4 py-3 font-medium">{t('members.blood')}</th>
              <th className="px-4 py-3 font-medium">{t('members.type')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">{t('common.status')}</th>
              <th className="px-2 py-3"><span className="sr-only">{t('members.edit')}</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-3">
                  <p className="break-words font-medium">{m.name}</p>
                  <p className="font-mono text-xs text-muted/70">{m.memberNo}</p>
                </td>
                <td className="hidden px-4 py-3 tabular-nums sm:table-cell"><a href={`tel:${m.phone}`}>{m.phone}</a></td>
                <td className="hidden px-4 py-3 md:table-cell">{m.village}</td>
                <td className="px-4 py-3 font-semibold text-accent">{m.bloodGroup}</td>
                <td className="px-4 py-3"><Badge tone={m.type === 'permanent' ? 'brand' : 'amber'}>{t(`members.${m.type}`)}</Badge></td>
                <td className="hidden px-4 py-3 md:table-cell"><Badge tone={m.status === 'active' ? 'green' : 'slate'}>{t(`members.${m.status}`)}</Badge></td>
                <td className="whitespace-nowrap px-2 py-3 text-right">
                  <button type="button" onClick={() => startEdit(m)} aria-label={`${t('members.edit')}: ${m.name}`} className="rounded-lg p-2 text-muted hover:bg-paper-2 hover:text-ink">
                    <Pencil size={16} />
                  </button>
                  {isOwner && (
                    <button type="button" onClick={() => setRemoving(m)} aria-label={`${t('members.delete')}: ${m.name}`} className="rounded-lg p-2 text-muted hover:bg-accent-soft hover:text-accent">
                      <Trash2 size={16} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={open} onClose={close} title={t(editing ? 'members.edit' : 'members.add')}>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('common.name')} error={error ?? undefined}>
            <Input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t('members.type')} hint={t(editing ? 'members.typeChangeHelp' : 'members.typeHelp')}>
            <div className="grid grid-cols-2 gap-2">
              {(['permanent', 'supporter'] as const).map((ty) => (
                <label key={ty} className={`cursor-pointer rounded-lg px-3 py-2.5 text-center text-sm ring-1 ${form.type === ty ? 'bg-ink text-white ring-ink' : 'ring-line hover:bg-paper'}`}>
                  <input type="radio" name="type" className="sr-only" checked={form.type === ty} onChange={() => setForm({ ...form, type: ty })} />
                  {t(`members.${ty}`)}
                </label>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('common.phone')}>
              <Input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label={t('members.village')}>
              <Input maxLength={100} value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} />
            </Field>
            <Field label={t('members.blood')}>
              <Select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
                <option value="">—</option>
                {BLOOD.map((b) => <option key={b}>{b}</option>)}
              </Select>
            </Field>
            {editing && (
              <Field label={t('common.status')}>
                <Select value={form.status === 'pending' ? 'active' : form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Member['status'] })}>
                  <option value="active">{t('members.active')}</option>
                  <option value="inactive">{t('members.inactive')}</option>
                </Select>
              </Field>
            )}
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending || update.isPending}>{t(editing ? 'common.save' : 'members.add')}</Button>
        </form>
      </Modal>
      <Modal open={!!removing} onClose={() => !remove.isPending && setRemoving(null)} title={t('members.deleteTitle')}>
        <div className="space-y-4">
          <p className="text-sm text-muted">{t('members.deleteBody', { name: removing?.name ?? '' })}</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={remove.isPending} onClick={() => setRemoving(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" className="flex-1" busy={remove.isPending} onClick={confirmRemove}>{remove.isPending ? t('common.working') : t('members.deleteConfirm')}</Button>
          </div>
        </div>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
