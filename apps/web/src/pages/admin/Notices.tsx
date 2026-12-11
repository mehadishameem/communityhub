import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Pin, Plus } from 'lucide-react'
import type { Notice } from '../../api/types'
import { useCommunityMutation, useNotices } from '../../api/hooks'
import { useToast } from '../../lib/useToast'
import { Button, Card, Field, Input, Loading, Modal, SectionTitle, Textarea, Toast } from '../../components/ui'
import { date } from '../../lib/format'

export default function Notices() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { data, isLoading } = useNotices()
  const add = useCommunityMutation<Partial<Notice>>('/notices')
  const [form, setForm] = useState({ title: '', body: '', pinned: false })
  const toast = useToast()
  const open = params.get('new') === '1'
  const close = () => setParams({})
  if (isLoading) return <Loading />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    await add.mutateAsync(form)
    setForm({ title: '', body: '', pinned: false })
    close()
    toast.show(t('noticesPage.posted'))
  }

  return (
    <>
      <SectionTitle title={t('noticesPage.title')} action={<Button onClick={() => setParams({ new: '1' })}><Plus size={16} /> {t('noticesPage.add')}</Button>} />
      <div className="space-y-3">
        {data?.map((n) => (
          <Card key={n.id}>
            <div className="flex items-start gap-2">
              {n.pinned && <Pin size={16} className="mt-0.5 text-accent" />}
              <div>
                <h3 className="font-semibold">{n.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{n.body}</p>
                <p className="mt-2 text-xs text-slate-400">{date(n.date)}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={open} onClose={close} title={t('noticesPage.add')}>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('common.title')}><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label={t('noticesPage.body')}><Textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} /> {t('noticesPage.pin')}
          </label>
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending}>{t('noticesPage.add')}</Button>
        </form>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
