import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Search, UserPlus } from 'lucide-react'
import type { Member } from '../../api/types'
import { useCommunityMutation, useMembers } from '../../api/hooks'
import { ApiError } from '../../api/client'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Field, Input, Loading, Modal, SectionTitle, Select, Toast } from '../../components/ui'
import { num } from '../../lib/format'

export default function Members() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { data, isLoading } = useMembers()
  const add = useCommunityMutation<Partial<Member>>('/members')
  const [q, setQ] = useState('')
  const [blood, setBlood] = useState('')
  const [form, setForm] = useState({ name: '', phone: '', village: '', bloodGroup: '', category: 'general' as Member['category'] })
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()
  const open = params.get('new') === '1'
  const close = () => setParams({})

  if (isLoading) return <Loading label={t('common.loading')} />
  const list = (data ?? []).filter((m) => m.name.toLowerCase().includes(q.toLowerCase()) && (!blood || m.bloodGroup === blood))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await add.mutateAsync(form)
      setForm({ name: '', phone: '', village: '', bloodGroup: '', category: 'general' })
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
        subtitle={t('members.count', { n: num(data?.length ?? 0) })}
        action={<Button onClick={() => setParams({ new: '1' })}><UserPlus size={16} /> {t('members.add')}</Button>}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder={t('contributions.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select aria-label={t('members.blood')} className="w-40" value={blood} onChange={(e) => setBlood(e.target.value)}>
          <option value="">{t('members.blood')}: {t('common.all')}</option>
          {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => <option key={b}>{b}</option>)}
        </Select>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="px-4 py-3 font-medium">{t('common.name')}</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">{t('common.phone')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">{t('members.village')}</th>
              <th className="px-4 py-3 font-medium">{t('members.blood')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">{t('members.category')}</th>
              <th className="px-4 py-3 font-medium">{t('common.status')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-3">
                  <p className="font-medium">{m.name}</p>
                  <p className="font-mono text-xs text-slate-400">{m.memberNo}</p>
                </td>
                <td className="hidden px-4 py-3 tabular-nums sm:table-cell"><a href={`tel:${m.phone}`}>{m.phone}</a></td>
                <td className="hidden px-4 py-3 md:table-cell">{m.village}</td>
                <td className="px-4 py-3 font-semibold text-rose-600">{m.bloodGroup}</td>
                <td className="hidden px-4 py-3 md:table-cell">{t(`members.${m.category}`)}</td>
                <td className="px-4 py-3"><Badge tone={m.status === 'active' ? 'green' : 'slate'}>{t(`members.${m.status}`)}</Badge></td>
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
                {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => <option key={b}>{b}</option>)}
              </Select>
            </Field>
            <Field label={t('members.category')}>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Member['category'] })}>
                <option value="general">{t('members.general')}</option>
                <option value="life">{t('members.life')}</option>
                <option value="student">{t('members.student')}</option>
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
