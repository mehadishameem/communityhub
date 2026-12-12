import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Phone, Search, UserPlus } from 'lucide-react'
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
    onSuccess: () => qc.invalidateQueries({ queryKey: [slug] }),
  })
  const [q, setQ] = useState('')
  const [blood, setBlood] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const blank = { name: '', phone: '', village: '', bloodGroup: '', type: 'permanent' as Member['type'] }
  const [form, setForm] = useState(blank)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()
  const open = params.get('new') === '1'
  const close = () => setParams({})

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
      await add.mutateAsync(form)
      setForm(blank)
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
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{m.name}</p>
                  <p className="text-sm text-muted">{m.village} · {t('members.applied', { date: date(m.joinedAt) })}</p>
                </div>
                <a href={`tel:${m.phone}`} className="inline-flex items-center gap-1.5 text-sm text-ink"><Phone size={14} /> {m.phone}</a>
                <Button size="sm" disabled={accept.isPending} onClick={() => accept.mutate(m.id, { onSuccess: () => toast.show(t('members.added')) })}>
                  <Check size={14} /> {t('members.approveApp')}
                </Button>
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
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-3">
                  <p className="font-medium">{m.name}</p>
                  <p className="font-mono text-xs text-muted/70">{m.memberNo}</p>
                </td>
                <td className="hidden px-4 py-3 tabular-nums sm:table-cell"><a href={`tel:${m.phone}`}>{m.phone}</a></td>
                <td className="hidden px-4 py-3 md:table-cell">{m.village}</td>
                <td className="px-4 py-3 font-semibold text-accent">{m.bloodGroup}</td>
                <td className="px-4 py-3"><Badge tone={m.type === 'permanent' ? 'brand' : 'amber'}>{t(`members.${m.type}`)}</Badge></td>
                <td className="hidden px-4 py-3 md:table-cell"><Badge tone={m.status === 'active' ? 'green' : 'slate'}>{t(`members.${m.status}`)}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={open} onClose={close} title={t('members.add')}>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('common.name')} error={error ?? undefined}>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t('members.type')} hint={t('members.typeHelp')}>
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
              <Input value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} />
            </Field>
            <Field label={t('members.blood')}>
              <Select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
                <option value="">—</option>
                {BLOOD.map((b) => <option key={b}>{b}</option>)}
              </Select>
            </Field>
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending}>{t('members.add')}</Button>
        </form>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
