import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { FileText, Plus, Upload } from 'lucide-react'
import type { Expense } from '../../api/types'
import { useCommunity, useCommunityMutation, useExpenses, useFunds } from '../../api/hooks'
import { ApiError } from '../../api/client'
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
  const add = useCommunityMutation<Partial<Expense>>('/expenses')
  const toast = useToast()
  const today = new Date().toISOString().slice(0, 10)
  const blank = { title: '', amount: '', date: today, category: 'Relief', fund: 'general', description: '', receiptName: '' }
  const [form, setForm] = useState(blank)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const open = params.get('new') === '1'
  const close = () => setParams({})

  if (isLoading) return <Loading label={t('common.loading')} />
  const total = (data ?? []).reduce((s, e) => s + e.amount, 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await add.mutateAsync({ ...form, amount: toPoisha(form.amount), receiptName: form.receiptName || undefined, createdBy: session?.name })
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
      <Card className="divide-y divide-slate-100 p-0">
        {data?.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{e.title}</p>
              <p className="text-xs text-slate-500">
                {date(e.date)} · {e.createdBy} · <Badge>{e.category}</Badge>{' '}
                {community?.modules.funds && <Badge tone="brand">{funds?.find((f) => f.id === e.fund)?.name}</Badge>}
              </p>
            </div>
            {e.receiptName && <FileText size={16} className="text-slate-400" aria-label={e.receiptName} />}
            <span className="font-semibold tabular-nums">{money(e.amount)}</span>
          </div>
        ))}
      </Card>

      <Modal open={open} onClose={close} title={t('expensesPage.add')}>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label={t('common.title')} error={errors.title && t('common.error')}>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('common.amount') + ' (৳)'} error={errors.amount && t('common.error')}>
              <Input type="number" inputMode="numeric" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
            <Field label={t('common.date')}>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label={t('common.category')}>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            {community?.modules.funds && (
              <Field label={t('common.fund')}>
                <Select value={form.fund} onChange={(e) => setForm({ ...form, fund: e.target.value })}>
                  {funds?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </Select>
              </Field>
            )}
          </div>
          <Field label={t('common.description')}>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600 hover:bg-slate-50">
            <Upload size={18} />
            <span className="flex-1">{form.receiptName || t('expensesPage.file')}</span>
            <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => setForm({ ...form, receiptName: e.target.files?.[0]?.name ?? '' })} />
          </label>
          <Button type="submit" size="lg" className="w-full" disabled={add.isPending}>{t('expensesPage.add')}</Button>
        </form>
      </Modal>
      <Toast message={toast.message} />
    </>
  )
}
