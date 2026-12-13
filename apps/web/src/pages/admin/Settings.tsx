import { useEffect, useState } from 'react'
import { ExportData } from '../../components/ExportData'
import { METHODS, normMethod } from '../../components/MethodSelect'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import type { Community, PaymentMethod } from '../../api/types'
import { useCommunity, useCommunityMutation, useFunds } from '../../api/hooks'
import { useToast } from '../../lib/useToast'
import { Button, Card, Field, Input, Loading, SectionTitle, Select, Toast } from '../../components/ui'
import { LogoUpload } from '../../components/LogoUpload'
import { ModuleToggles } from '../../components/ModuleToggles'
import { Tabs } from '../../components/Tabs'
import { AppealsEditor, ContactEditor, FundsEditor, HomeContentEditor } from '../../components/SettingsEditors'
import { useSearchParams } from 'react-router'

export default function Settings() {
  const { t } = useTranslation()
  const { data } = useCommunity()
  const save = useCommunityMutation<Partial<Community>>('/settings', 'PATCH')
  const funds = useFunds()
  const [form, setForm] = useState<Community | null>(null)
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') ?? 'general') as 'general' | 'home' | 'money' | 'features'
  useEffect(() => { if (data && !form) setForm(structuredClone(data)) }, [data, form])

  // Live preview of colours while editing
  useEffect(() => {
    if (!form) return
    document.documentElement.style.setProperty('--brand', form.brand)
    document.documentElement.style.setProperty('--accent', form.accent)
  }, [form])

  if (!form) return <Loading variant="card" />
  const set = <K extends keyof Community>(k: K, v: Community[K]) => setForm({ ...form, [k]: v })
  const setMethod = (i: number, patch: Partial<PaymentMethod>) =>
    set('paymentMethods', form.paymentMethods.map((m, j) => (j === i ? { ...m, ...patch } : m)))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    await save.mutateAsync(form)
    toast.show(t('common.saved'))
  }

  return (
    <form onSubmit={submit} className="space-y-6 pb-16">
      <SectionTitle title={t('settings.title')} action={<Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>} />

      <Tabs value={tab} onChange={(v) => setParams(v === 'general' ? {} : { tab: v })} items={[
        { value: 'general', label: t('editors.tabs.general') },
        { value: 'home', label: t('editors.tabs.home') },
        { value: 'money', label: t('editors.tabs.money') },
        { value: 'features', label: t('editors.tabs.features') },
      ]} />

      {tab === 'general' && (
        <>
      <Card>
        <h2 className="mb-4 font-semibold">{t('settings.branding')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('settings.nameEn')}><Input value={form.name.en} onChange={(e) => set('name', { ...form.name, en: e.target.value })} /></Field>
          <Field label={t('settings.nameBn')}><Input value={form.name.bn} onChange={(e) => set('name', { ...form.name, bn: e.target.value })} /></Field>
          <Field label={`${t('settings.tagline')} (EN)`}><Input value={form.tagline.en} onChange={(e) => set('tagline', { ...form.tagline, en: e.target.value })} /></Field>
          <Field label={`${t('settings.tagline')} (বাংলা)`}><Input value={form.tagline.bn} onChange={(e) => set('tagline', { ...form.tagline, bn: e.target.value })} /></Field>
          <div className="sm:col-span-2">
            <Field label={t('settings.logo')}>
              <LogoUpload value={form.logoUrl} fallback={form.logoText} brand={form.brand} onChange={(url) => set('logoUrl', url)} />
            </Field>
          </div>
          <Field label={t('settings.logoText')} hint={t('settings.logoTextHelp')}><Input maxLength={4} value={form.logoText} onChange={(e) => set('logoText', e.target.value.toUpperCase())} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('settings.brand')}>
              <input type="color" aria-label={t('settings.brand')} value={form.brand} onChange={(e) => set('brand', e.target.value)} className="h-11 w-full cursor-pointer rounded-xl ring-1 ring-line" />
            </Field>
            <Field label={t('settings.accent')}>
              <input type="color" aria-label={t('settings.accent')} value={form.accent} onChange={(e) => set('accent', e.target.value)} className="h-11 w-full cursor-pointer rounded-xl ring-1 ring-line" />
            </Field>
          </div>
          <Field label={t('settings.language')}>
            <Select value={form.locale} onChange={(e) => set('locale', e.target.value as Community['locale'])}>
              <option value="bn">বাংলা</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <Field label={t('settings.dues')}>
            <Input type="number" min={0} value={form.monthlyDue / 100} onChange={(e) => set('monthlyDue', Math.round(Number(e.target.value) * 100))} />
          </Field>
          <Field label={t('settings.duesFrom')} hint={t('settings.duesFromHelp')}>
            <Input type="month" value={form.duesFrom ?? ''} onChange={(e) => set('duesFrom', e.target.value)} />
          </Field>
          {(funds.data?.length ?? 0) > 1 && (
            <Field label={t('settings.duesFund')}>
              <Select value={form.duesFund ?? 'general'} onChange={(e) => set('duesFund', e.target.value)}>
                {funds.data!.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </Field>
          )}
        </div>
      </Card>
      <Card>
        <h2 className="mb-4 font-semibold">{t('editors.contact')}</h2>
        <ContactEditor value={form.contact} onChange={(v) => set('contact', v)} />
      </Card>
        </>
      )}
      {tab === 'home' && <HomeContentEditor value={form.content} onChange={(v) => set('content', v)} />}
      {tab === 'money' && (
        <>
      <Card>
        <h2 className="font-semibold">{t('settings.payments')}</h2>
        <p className="mb-4 mt-0.5 text-sm text-muted">{t('editors.paymentsHint')}</p>
        <div className="space-y-3">
          {form.paymentMethods.map((m, i) => (
            <div key={m.id} className="grid grid-cols-[7rem_1fr_auto] gap-2 sm:grid-cols-[8rem_1fr_1fr_auto]">
              <Select aria-label={t('common.method')} value={normMethod(m.type)} onChange={(e) => setMethod(i, { type: e.target.value as PaymentMethod['type'] })}>
                {METHODS.map((x) => <option key={x} value={x}>{t(`methods.${x}`)}</option>)}
              </Select>
              <Input aria-label="Label" className="hidden sm:block" value={m.label} onChange={(e) => setMethod(i, { label: e.target.value })} />
              <Input aria-label="Account" value={m.account} onChange={(e) => setMethod(i, { account: e.target.value })} />
              <Button type="button" variant="ghost" aria-label="Remove" onClick={() => set('paymentMethods', form.paymentMethods.filter((_, j) => j !== i))}>
                <Trash2 size={16} />
              </Button>
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => set('paymentMethods', [...form.paymentMethods, { id: `pm-${Date.now()}`, type: 'mobile', label: 'bKash', account: '' }])}>
            <Plus size={14} /> {t('common.add')}
          </Button>
        </div>
      </Card>
      <FundsEditor onToast={toast.show} />
      <AppealsEditor onToast={toast.show} />
        </>
      )}
      {tab === 'features' && (
        <>
      <Card>
        <h2 className="font-semibold">{t('settings.modules')}</h2>
        <p className="mb-4 text-sm text-muted">{t('settings.modulesHelp')}</p>
        <ModuleToggles value={form.modules} onChange={(v) => set('modules', v)} />
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">{t('settings.visibility')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {(['contributions', 'finances'] as const).map((k) => (
            <Field key={k} label={t(`settings.${k}Vis`)}>
              <Select value={form.visibility[k]} onChange={(e) => set('visibility', { ...form.visibility, [k]: e.target.value })}>
                <option value="public">{t('settings.public')}</option>
                <option value="members">{t('settings.membersOnly')}</option>
              </Select>
            </Field>
          ))}
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-brand" checked={form.listed !== false} onChange={(e) => set('listed', e.target.checked)} />
          {t('platform.listed')}
        </label>
      </Card>
        </>
      )}
      <div className="mt-6"><ExportData /></div>
      <Toast message={toast.message} />
    </form>
  )
}
