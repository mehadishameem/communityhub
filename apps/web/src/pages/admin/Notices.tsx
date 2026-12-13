import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Pencil, Pin, Plus, Trash2 } from 'lucide-react'
import type { Notice } from '../../api/types'
import { useCommunityMutation, useCommunityRequest, useNotices } from '../../api/hooks'
import { ApiError } from '../../api/client'
import { useToast } from '../../lib/useToast'
import { Button, Card, Field, Input, Loading, Modal, SectionTitle, Textarea, Toast } from '../../components/ui'
import { date } from '../../lib/format'

export default function Notices() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { data, isLoading } = useNotices()
  const add = useCommunityMutation<Partial<Notice>>('/notices')
  const req = useCommunityRequest()
  const [form, setForm] = useState({ title: '', body: '', pinned: false })
  const [editing, setEditing] = useState<Notice | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()
  const open = params.get('new') === '1' || !!editing
  const close = () => { setEditing(null); setError(null); setForm({ title: '', body: '', pinned: false }); setParams({}) }
  if (isLoading) return <Loading />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      if (editing) await req.mutateAsync({ path: `/notices/${editing.id}`, method: 'PATCH', body: form })
      else await add.mutateAsync(form)
      close()
      toast.show(editing ? t('noticesPage.updated') : t('noticesPage.posted'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  const remove = async (id: string) => {
    try {
      await req.mutateAsync({ path: `/notices/${id}`, method: 'DELETE' })
      setDeleting(null)
      toast.show(t('noticesPage.deleted'))
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : t('common.error'))
    }
  }

  return (
    <>
      <SectionTitle title={t('noticesPage.title')} action={<Button onClick={() => setParams({ new: '1' })}><Plus size={16} /> {t('noticesPage.add')}</Button>} />
      <div className="space-y-3">
        {data?.map((n) => (
          <Card key={n.id}>
            <div className="flex items-start gap-2">
              {n.pinned && <Pin size={16} className="mt-0.5 text-accent" />}
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{n.title}</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-muted">{n.body}</p>
                <p className="mt-2 text-xs text-muted/70">{date(n.date)}</p>
              </div>
              <div className="-mr-2 -mt-2 flex shrink-0">
                <Button size="sm" variant="ghost" aria-label={t('noticesPage.edit')} onClick={() => { setEditing(n); setForm({ title: n.title, body: n.body, pinned: n.pinned }) }}><Pencil size={16} /></Button>
                <Button size="sm" variant="ghost" aria-label={t('noticesPage.delete')} className="text-accent" onClick={() => setDeleting(n.id)}><Trash2 size={16} /></Button>
              </div>
            </div>
            {deleting === n.id && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-2 text-sm">
                <span>{t('noticesPage.confirmDelete')}</span>
                <span className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setDeleting(null)}>{t('common.cancel')}</Button>
                  <Button size="sm" variant="accent" disabled={req.isPending} onClick={() => remove(n.id)}>{t('noticesPage.delete')}</Button>
                </span>
              </div>
            )}
          </Card>
        ))}
      </div>
      <Modal open={open} onClose={close} title={editing ? t('noticesPage.edit') : t('noticesPage.add')}>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('common.title')}><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label={t('noticesPage.body')}><Textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} /> {t('noticesPage.pin')}
          </label>
          {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending || req.isPending}>{editing ? t('common.save') : t('noticesPage.add')}</Button>
        </form>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
