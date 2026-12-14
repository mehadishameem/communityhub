import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Campaign, Community, HomeContent, L, ServiceIcon } from '../api/types'
import { api, ApiError } from '../api/client'
import { useCampaigns, useCommunityMutation, useFunds, useSlug } from '../api/hooks'
import { useQueryClient } from '@tanstack/react-query'
import { money, toPoisha, date } from '../lib/format'
import { TODAY } from '../mocks/data'
import { Badge, Button, Card, Field, Input, Modal, Select, Textarea } from './ui'

/* ---------- small building blocks ---------- */

/** One text in both languages, side by side. */
export function LText({ label, value, onChange, rows }: { label: string; value: L; onChange: (v: L) => void; rows?: number }) {
  const Box = rows ? Textarea : Input
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`${label} (বাংলা)`}><Box rows={rows} value={value.bn} onChange={(e) => onChange({ ...value, bn: e.target.value })} /></Field>
      <Field label={`${label} (English)`}><Box rows={rows} value={value.en} onChange={(e) => onChange({ ...value, en: e.target.value })} /></Field>
    </div>
  )
}

/** A list of cards you can add to, reorder and remove from. */
export function Repeater<T>({ items, onChange, blank, addLabel, title, children }: {
  items: T[]
  onChange: (items: T[]) => void
  blank: () => T
  addLabel: string
  title: (item: T, i: number) => string
  children: (item: T, set: (patch: Partial<T>) => void) => ReactNode
}) {
  const { t } = useTranslation()
  const move = (i: number, d: number) => {
    const next = [...items]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }
  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={i} className="rounded-xl bg-paper p-4 ring-1 ring-line/60">
          <div className="mb-3 flex items-center gap-1">
            <span className="flex-1 truncate text-sm font-semibold">{title(item, i) || `#${i + 1}`}</span>
            <Button type="button" variant="ghost" size="sm" aria-label={t('editors.up')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></Button>
            <Button type="button" variant="ghost" size="sm" aria-label={t('editors.down')} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></Button>
            <Button type="button" variant="ghost" size="sm" aria-label={t('editors.removeItem')} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={15} /></Button>
          </div>
          <div className="space-y-3">{children(item, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))))}</div>
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" onClick={() => onChange([...items, blank()])}><Plus size={14} /> {addLabel}</Button>
    </div>
  )
}

const emptyL = (): L => ({ bn: '', en: '' })

/* ---------- contact ---------- */

export function ContactEditor({ value, onChange }: { value: Community['contact']; onChange: (v: Community['contact']) => void }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('editors.address')}><Input value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} /></Field>
        <Field label={t('editors.email')}><Input type="email" value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value })} /></Field>
        <Field label={t('editors.hours')} hint={t('editors.hoursHint')}><Input value={value.hours} onChange={(e) => onChange({ ...value, hours: e.target.value })} /></Field>
        <Field label={`${t('editors.mapUrl')} (${t('common.optional')})`} hint={t('editors.mapUrlHint')}><Input type="url" inputMode="url" placeholder="https://maps.app.goo.gl/…" value={value.mapUrl ?? ''} onChange={(e) => onChange({ ...value, mapUrl: e.target.value })} /></Field>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">{t('editors.phones')}</p>
        <div className="space-y-2">
          {value.phones.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <Input aria-label={t('editors.phoneWho')} placeholder={t('editors.phoneWho')} value={p.name} onChange={(e) => onChange({ ...value, phones: value.phones.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <Input aria-label={t('common.phone')} inputMode="tel" check="text" maxLength={20} placeholder="01XXX-XXXXXX" value={p.number} onChange={(e) => onChange({ ...value, phones: value.phones.map((x, j) => (j === i ? { ...x, number: e.target.value } : x)) })} />
              <Button type="button" variant="ghost" aria-label={t('editors.removeItem')} onClick={() => onChange({ ...value, phones: value.phones.filter((_, j) => j !== i) })}><Trash2 size={16} /></Button>
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => onChange({ ...value, phones: [...value.phones, { name: '', number: '' }] })}><Plus size={14} /> {t('editors.addPhone')}</Button>
        </div>
      </div>
    </div>
  )
}

/* ---------- home page ---------- */

const ICONS: ServiceIcon[] = ['relief', 'education', 'health', 'blood', 'water', 'elderly', 'mosque', 'sports']

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="mb-4 mt-0.5 text-sm text-muted">{hint}</p>}
      <div className={hint ? '' : 'mt-4'}>{children}</div>
    </Card>
  )
}

export function HomeContentEditor({ value, onChange }: { value: HomeContent; onChange: (v: HomeContent) => void }) {
  const { t } = useTranslation()
  const set = <K extends keyof HomeContent>(k: K, v: HomeContent[K]) => onChange({ ...value, [k]: v })
  const pick = (l: L) => l.bn || l.en
  return (
    <div className="space-y-6">
      <Section title={t('editors.top')}>
        <div className="space-y-4">
          <LText label={t('settings.headline')} value={value.headline} onChange={(v) => set('headline', v)} rows={2} />
          <LText label={t('settings.intro')} value={value.intro} onChange={(v) => set('intro', v)} rows={3} />
          <div className="w-40"><Field label={t('editors.founded')}><Input type="number" min={1800} max={new Date().getFullYear()} value={value.foundedYear || ''} onChange={(e) => set('foundedYear', Number(e.target.value))} /></Field></div>
        </div>
      </Section>

      <Section title={t('editors.about')}>
        <div className="space-y-4">
          <LText label={t('settings.story')} value={value.story} onChange={(v) => set('story', v)} rows={5} />
          <LText label={t('editors.quote')} value={value.quote.text} onChange={(v) => set('quote', { ...value.quote, text: v })} rows={2} />
          <LText label={t('editors.quoteBy')} value={value.quote.by} onChange={(v) => set('quote', { ...value.quote, by: v })} />
        </div>
      </Section>

      <Section title={t('editors.services')} hint={t('editors.servicesHint')}>
        <Repeater items={value.services} onChange={(v) => set('services', v)} addLabel={t('editors.addService')} title={(x) => pick(x.title)}
          blank={() => ({ icon: 'relief' as ServiceIcon, title: emptyL(), body: emptyL() })}>
          {(x, upd) => (
            <>
              <div className="w-48">
                <Field label={t('editors.icon')}>
                  <Select value={x.icon} onChange={(e) => upd({ icon: e.target.value as ServiceIcon })}>
                    {ICONS.map((i) => <option key={i} value={i}>{t(`editors.icons.${i}`)}</option>)}
                  </Select>
                </Field>
              </div>
              <LText label={t('common.title')} value={x.title} onChange={(v) => upd({ title: v })} />
              <LText label={t('common.description')} value={x.body} onChange={(v) => upd({ body: v })} rows={2} />
            </>
          )}
        </Repeater>
      </Section>

      <Section title={t('editors.impact')} hint={t('editors.impactHint')}>
        <Repeater items={value.impact} onChange={(v) => set('impact', v)} addLabel={t('editors.addImpact')} title={(x) => `${x.value} ${pick(x.label)}`}
          blank={() => ({ value: '', label: emptyL() })}>
          {(x, upd) => (
            <>
              <div className="w-48"><Field label={t('editors.number')}><Input value={x.value} placeholder="১২০+" onChange={(e) => upd({ value: e.target.value })} /></Field></div>
              <LText label={t('editors.label')} value={x.label} onChange={(v) => upd({ label: v })} />
            </>
          )}
        </Repeater>
      </Section>

      <Section title={t('editors.stories')} hint={t('editors.storiesHint')}>
        <Repeater items={value.stories} onChange={(v) => set('stories', v)} addLabel={t('editors.addStory')} title={(x) => pick(x.title)}
          blank={() => ({ date: TODAY.toISOString().slice(0, 10), tag: emptyL(), title: emptyL(), body: emptyL() })}>
          {(x, upd) => (
            <>
              <div className="w-48"><Field label={t('common.date')}><Input type="date" value={x.date} onChange={(e) => upd({ date: e.target.value })} /></Field></div>
              <LText label={t('editors.tag')} value={x.tag} onChange={(v) => upd({ tag: v })} />
              <LText label={t('common.title')} value={x.title} onChange={(v) => upd({ title: v })} />
              <LText label={t('editors.storyBody')} value={x.body} onChange={(v) => upd({ body: v })} rows={3} />
            </>
          )}
        </Repeater>
      </Section>

      <Section title={t('editors.committee')} hint={t('editors.committeeHint')}>
        <Repeater items={value.committee} onChange={(v) => set('committee', v)} addLabel={t('editors.addPerson')} title={(x) => x.name}
          blank={() => ({ name: '', role: emptyL(), phone: '' })}>
          {(x, upd) => (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('common.name')}><Input value={x.name} onChange={(e) => upd({ name: e.target.value })} /></Field>
                <Field label={`${t('common.phone')} (${t('common.optional')})`}><Input inputMode="tel" check="text" maxLength={20} value={x.phone ?? ''} onChange={(e) => upd({ phone: e.target.value })} /></Field>
              </div>
              <LText label={t('editors.position')} value={x.role} onChange={(v) => upd({ role: v })} />
            </>
          )}
        </Repeater>
      </Section>

      <Section title={t('editors.faqs')}>
        <Repeater items={value.faqs} onChange={(v) => set('faqs', v)} addLabel={t('editors.addFaq')} title={(x) => pick(x.q)}
          blank={() => ({ q: emptyL(), a: emptyL() })}>
          {(x, upd) => (
            <>
              <LText label={t('editors.question')} value={x.q} onChange={(v) => upd({ q: v })} />
              <LText label={t('editors.answer')} value={x.a} onChange={(v) => upd({ a: v })} rows={3} />
            </>
          )}
        </Repeater>
      </Section>
    </div>
  )
}

/* ---------- funds: saved straight away ---------- */

export function FundsEditor({ onToast }: { onToast: (m: string) => void }) {
  const { t } = useTranslation()
  const slug = useSlug()
  const qc = useQueryClient()
  const { data: funds } = useFunds()
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const call = async (path: string, method: string, body?: unknown, ok?: string) => {
    setError(null)
    try {
      await api(`/communities/${slug}/funds${path}`, { method, body })
      void qc.invalidateQueries({ queryKey: [slug] })
      if (ok) onToast(ok)
      return true
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
      return false
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">{t('editors.funds')}</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted">{t('editors.fundsHint')}</p>
      <div className="divide-y divide-line/70 rounded-xl ring-1 ring-line/60">
        {funds?.map((f) => (
          <div key={f.id} className="flex items-center gap-2 px-4 py-3">
            {editing === f.id ? (
              <>
                <Input aria-label={t('editors.fundName')} autoFocus value={name} onChange={(e) => setName(e.target.value)} className="flex-1" />
                <Button type="button" size="sm" aria-label={t('common.save')} onClick={async () => { if (await call(`/${f.id}`, 'PATCH', { name }, t('common.saved'))) setEditing(null) }}><Check size={15} /></Button>
                <Button type="button" variant="ghost" size="sm" aria-label={t('common.cancel')} onClick={() => setEditing(null)}><X size={15} /></Button>
              </>
            ) : (
              <>
                <span className="flex-1 font-medium">{f.name}</span>
                <span className="text-sm text-muted">{money(f.balance)}</span>
                <Button type="button" variant="ghost" size="sm" aria-label={t('editors.rename', { name: f.name })} onClick={() => { setEditing(f.id); setName(f.name) }}><Pencil size={15} /></Button>
                {f.id !== 'general' && (
                  <Button type="button" variant="ghost" size="sm" aria-label={t('editors.removeFund', { name: f.name })} onClick={() => call(`/${f.id}`, 'DELETE', undefined, t('editors.fundRemoved'))}><Trash2 size={15} /></Button>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input aria-label={t('editors.newFund')} placeholder={t('editors.newFundPh')} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <Button type="button" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={async () => { if (await call('', 'POST', { name: newName }, t('editors.fundAdded'))) setNewName('') }}><Plus size={15} /> {t('common.add')}</Button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
    </Card>
  )
}

/* ---------- appeals: saved straight away ---------- */

type AppealForm = { id?: string; title: string; description: string; goal: string; endsAt: string; fund: string }
const blankAppeal = (): AppealForm => ({ title: '', description: '', goal: '', endsAt: '', fund: 'general' })

export function AppealsEditor({ onToast }: { onToast: (m: string) => void }) {
  const { t } = useTranslation()
  const { data: campaigns } = useCampaigns()
  const { data: funds } = useFunds()
  const create = useCommunityMutation<Partial<Campaign>>('/campaigns')
  const slug = useSlug()
  const qc = useQueryClient()
  const [form, setForm] = useState<AppealForm | null>(null)
  const [error, setError] = useState<string | null>(null)

  const patch = async (id: string, body: Partial<Campaign>) => {
    await api(`/communities/${slug}/campaigns/${id}`, { method: 'PATCH', body })
    void qc.invalidateQueries({ queryKey: [slug] })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    setError(null)
    const body = { title: form.title, description: form.description, goal: toPoisha(form.goal), endsAt: form.endsAt, fund: form.fund }
    try {
      if (form.id) await patch(form.id, body)
      else await create.mutateAsync(body)
      onToast(form.id ? t('common.saved') : t('appeals.created'))
      setForm(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }

  const status = (c: Campaign) => (c.closed ? 'closed' : new Date(c.endsAt) < TODAY ? 'ended' : 'open')

  return (
    <Card>
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <h2 className="font-semibold">{t('appeals.title')}</h2>
          <p className="mt-0.5 text-sm text-muted">{t('appeals.hint')}</p>
        </div>
        <Button type="button" size="sm" onClick={() => { setError(null); setForm(blankAppeal()) }}><Plus size={15} /> {t('appeals.new')}</Button>
      </div>
      <div className="mt-4 space-y-3">
        {campaigns?.map((c) => {
          const st = status(c)
          return (
            <div key={c.id} className="rounded-xl bg-paper p-4 ring-1 ring-line/60">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 font-medium">{c.title}</span>
                <Badge tone={st === 'open' ? 'green' : 'slate'}>{t(`appeals.status.${st}`)}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                {t('home.raisedOf', { raised: money(c.raised), goal: money(c.goal) })} · {t('appeals.until', { date: date(c.endsAt) })} · {funds?.find((f) => f.id === (c.fund ?? 'general'))?.name}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => { setError(null); setForm({ id: c.id, title: c.title, description: c.description, goal: String(c.goal / 100), endsAt: c.endsAt, fund: c.fund ?? 'general' }) }}>
                  <Pencil size={14} /> {t('appeals.edit')}
                </Button>
                {st === 'open' ? (
                  <Button type="button" variant="ghost" size="sm" onClick={async () => { await patch(c.id, { closed: true }); onToast(t('appeals.closedToast')) }}>{t('appeals.close')}</Button>
                ) : c.closed ? (
                  <Button type="button" variant="ghost" size="sm" onClick={async () => { await patch(c.id, { closed: false }); onToast(t('appeals.reopenedToast')) }}>{t('appeals.reopen')}</Button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? t('appeals.edit') : t('appeals.new')}>
        {form && (
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('common.title')}><Input required value={form.title} placeholder={t('appeals.titlePh')} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label={t('common.description')}><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('appeals.goal')}><Input required type="number" min={1} inputMode="numeric" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} /></Field>
              <Field label={t('appeals.endsAt')}><Input required type="date" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></Field>
            </div>
            <Field label={t('appeals.fund')} hint={t('appeals.fundHint')}>
              <Select value={form.fund} onChange={(e) => setForm({ ...form, fund: e.target.value })}>
                {funds?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </Field>
            {error && <p role="alert" className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={create.isPending}>{form.id ? t('common.save') : t('appeals.create')}</Button>
          </form>
        )}
      </Modal>
    </Card>
  )
}
