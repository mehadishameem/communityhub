import { todayBD } from '../../lib/validate'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { FileText, Pencil, Plus, Upload } from 'lucide-react'
import type { Expense } from '../../api/types'
import { useCommunity, useCommunityMutation, useExpenses, useFunds, useSlug } from '../../api/hooks'
import { api, ApiError, apiUrl } from '../../api/client'
import { useQueryClient } from '@tanstack/react-query'
import { useSession } from '../../lib/session'
import { useToast } from '../../lib/useToast'
import { Badge, Button, Card, Field, Input, Loading, Modal, SectionTitle, Select, Textarea, Toast } from '../../components/ui'
import { date, money, toPoisha } from '../../lib/format'

const CATEGORIES = ['Relief', 'Welfare', 'Education', 'Infrastructure', 'Events', 'Operations', 'Other']

export default function Expenses() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { session } = useSession()
  const { data: community } = useCommunity()
  const { data, isLoading } = useExpenses()
  const { data: funds } = useFunds()
  const add = useCommunityMutation<Partial<Expense>, Expense>('/expenses')
  const slug = useSlug()
  const qc = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  /** Sends the receipt file for an expense (PDF, JPG or PNG, up to 4 MB). */
  const upload = async (expenseId: string, f: File) => {
    if (f.size > 4 * 1024 * 1024) return toast.show(t('expensesPage.tooBig'))
    setUploading(expenseId)
    try {
      await api(`/communities/${slug}/expenses/${expenseId}/receipt?name=${encodeURIComponent(f.name)}`, { method: 'PUT', body: f })
      void qc.invalidateQueries({ queryKey: [slug] })
      toast.show(t('expensesPage.receiptSaved'))
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : t('common.error'))
    } finally {
      setUploading(null)
    }
  }
  const toast = useToast()
  const today = new Date().toISOString().slice(0, 10)
  const blank = { title: '', amount: '', date: today, category: 'Relief', fund: 'general', description: '', receiptName: '' }
  const [form, setForm] = useState(blank)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<Expense | null>(null)
  const open = params.get('new') === '1' || !!editing
  const close = () => {
    setEditing(null)
    setForm(blank)
    setErrors({})
    if (params.get('new')) setParams({})
  }
  const startEdit = (e: Expense) => {
    setEditing(e)
    setForm({ title: e.title, amount: String(e.amount / 100), date: e.date, category: e.category, fund: e.fund, description: e.description ?? '', receiptName: '' })
  }
  const cat = (c: string) => t(`expenseCats.${c}`, { defaultValue: c })

  if (isLoading) return <Loading label={t('common.loading')} />
  const total = (data ?? []).reduce((s, e) => s + e.amount, 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editing) {
        await api(`/communities/${slug}/expenses/${editing.id}`, {
          method: 'PATCH',
          body: { title: form.title, amount: toPoisha(form.amount), date: form.date, category: form.category, fund: form.fund, description: form.description },
        })
        void qc.invalidateQueries({ queryKey: [slug] })
        close()
        toast.show(t('common.saved'))
        return
      }
      const created = await add.mutateAsync({ ...form, amount: toPoisha(form.amount), receiptName: form.receiptName || undefined, createdBy: session?.name })
      if (file && created?.id) await upload(created.id, file)
      setFile(null)
      setForm(blank)
      setErrors({})
      close()
      toast.show(t('expensesPage.added'))
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields)
    }
  }

  return (
    <>
      <SectionTitle
        title={t('expensesPage.title')}
        subtitle={`${t('expensesPage.total')}: ${money(total)}`}
        action={<Button onClick={() => setParams({ new: '1' })}><Plus size={16} /> {t('expensesPage.add')}</Button>}
      />
      <Card className="divide-y divide-line/70 p-0">
        {data?.map((e) => (
          <div key={e.id} className="flex items-start gap-3 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{e.title}</p>
              {e.description && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-sm text-muted">{e.description}</p>}
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                <span>{date(e.date)}</span>
                <span>· {e.createdBy}</span>
                <Badge>{cat(e.category)}</Badge>
                {community?.modules.funds && <Badge tone="brand">{funds?.find((f) => f.id === e.fund)?.name}</Badge>}
              </p>
              <div className="mt-2">
                {e.hasReceipt ? (
                  <a href={apiUrl(`/communities/${slug}/expenses/${e.id}/receipt`)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm text-brand hover:underline" title={e.receiptName}>
                    <FileText size={16} /> {t('transparency.viewReceipt')}
                  </a>
                ) : (
                  <label className="inline-flex cursor-pointer items-center gap-1 text-sm text-muted hover:text-ink">
                    <Upload size={16} /> {uploading === e.id ? t('common.loading') : t('expensesPage.attach')}
                    <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" disabled={!!uploading} onChange={(ev) => { const f = ev.target.files?.[0]; if (f) void upload(e.id, f) }} />
                  </label>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="font-semibold tabular-nums">{money(e.amount)}</span>
              <button type="button" onClick={() => startEdit(e)} aria-label={t('expensesPage.edit')} className="rounded-lg p-2.5 text-muted hover:bg-paper-2 hover:text-ink sm:p-1.5"><Pencil size={16} /></button>
            </div>
          </div>
        ))}
      </Card>

      <Modal open={open} onClose={close} title={editing ? t('expensesPage.edit') : t('expensesPage.add')}>
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('common.title')} error={errors.title && t('valid.format')}>
            <Input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('common.amount') + ' (৳)'} error={errors.amount && t('valid.format')}>
              <Input required type="number" inputMode="numeric" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
            <Field label={t('common.date')}>
              <Input type="date" required max={todayBD()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label={t('common.category')}>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{cat(c)}</option>)}
              </Select>
            </Field>
            {community?.modules.funds && (
              <Field label={t('purpose.spentFrom')}>
                <Select value={form.fund} onChange={(e) => setForm({ ...form, fund: e.target.value })}>
                  {funds?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </Select>
              </Field>
            )}
          </div>
          <Field label={t('common.description')}>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          {!editing && <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line p-4 text-sm text-muted hover:bg-paper">
            <Upload size={18} />
            <span className="flex-1">{form.receiptName || t('expensesPage.file')}</span>
            <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setForm({ ...form, receiptName: f?.name ?? '' }) }} />
          </label>}
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending}>{editing ? t('common.save') : t('expensesPage.add')}</Button>
        </form>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
