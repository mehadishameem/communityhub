import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, HandHeart, Phone } from 'lucide-react'
import { useFunds } from '../../api/hooks'
import { type HelpKind, type HelpRequest, type HelpStatus, useHelpRequests, useHelpStats, useP2Request } from '../../api/phase2'
import { ApiError } from '../../api/client'
import { useToast } from '../../lib/useToast'
import { date, money, num, toPoisha } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Badge, Button, Card, Empty, Field, Input, Loading, SectionTitle, Select, Textarea, Toast } from '../../components/ui'

const KINDS: HelpKind[] = ['medical', 'education', 'food', 'housing', 'other']

/** Public: a family asks for help. Nothing about other requests is shown, only the year's total. */
export function HelpApply() {
  const { t } = useTranslation()
  const stats = useHelpStats()
  const req = useP2Request()
  const blank = { name: '', phone: '', village: '', kind: 'medical' as HelpKind, amount: '', story: '' }
  const [form, setForm] = useState(blank)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await req.mutateAsync({ path: '/help', body: { ...form, amountNeeded: form.amount ? toPoisha(form.amount) : 0 } })
      setForm(blank)
      setSent(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <SectionTitle title={t('p2.help.title')} subtitle={t('p2.help.subtitle')} />
      {stats.data && stats.data.families > 0 && (
        <Card className="mb-5 flex items-center gap-3 bg-brand-soft/60">
          <HandHeart className="shrink-0 text-brand" />
          <p className="text-sm">{t('p2.help.stats', { n: num(stats.data.families), amount: money(stats.data.amount) })}</p>
        </Card>
      )}
      <Card>
        {sent ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto mb-3 text-brand" size={32} />
            <p className="text-brand-ink">{t('p2.help.sent')}</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('p2.help.kind')}>
              <div className="flex flex-wrap gap-2">
                {KINDS.map((k) => (
                  <button type="button" key={k} onClick={() => setForm({ ...form, kind: k })} className={cn('rounded-full px-3.5 py-2 text-sm ring-1', form.kind === k ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{t(`p2.help.kinds.${k}`)}</button>
                ))}
              </div>
            </Field>
            <Field label={t('common.name')}><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('common.phone')}><Input required inputMode="tel" placeholder="01XXXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label={t('donate.village')}><Input value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} /></Field>
            </div>
            <Field label={t('p2.help.story')}><Textarea required rows={5} value={form.story} onChange={(e) => setForm({ ...form, story: e.target.value })} /></Field>
            <Field label={t('p2.help.amount')}><Input type="number" min="0" inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            {error && <p role="alert" className="text-sm text-accent">{error}</p>}
            <Button type="submit" className="w-full" disabled={req.isPending}>{t('common.submit')}</Button>
          </form>
        )}
      </Card>
    </div>
  )
}

const tone: Record<HelpStatus, 'amber' | 'brand' | 'green' | 'slate' | 'red'> = { new: 'red', reviewing: 'amber', approved: 'brand', declined: 'slate', helped: 'green' }
const TABS: (HelpStatus | 'open')[] = ['open', 'helped', 'declined']

/** Committee: read, check, approve or decline, and record the help given (which also books an expense). */
export function HelpAdmin() {
  const { t } = useTranslation()
  const { data, isLoading } = useHelpRequests()
  const [tab, setTab] = useState<(typeof TABS)[number]>('open')
  const toast = useToast()
  if (isLoading) return <Loading variant="list" />
  const list = (data ?? []).filter((h) => (tab === 'open' ? ['new', 'reviewing', 'approved'].includes(h.status) : h.status === tab))
  return (
    <>
      <SectionTitle title={t('p2.help.adminTitle')} subtitle={t('p2.help.adminSub')} />
      <div className="mb-4 flex gap-2">
        {TABS.map((x) => (
          <button key={x} onClick={() => setTab(x)} className={cn('rounded-full px-3.5 py-2 text-sm ring-1', tab === x ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
            {x === 'open' ? `${t('p2.help.status.new')} / ${t('p2.help.status.reviewing')}` : t(`p2.help.status.${x}`)}
            {x === 'open' && ` (${num((data ?? []).filter((h) => ['new', 'reviewing', 'approved'].includes(h.status)).length)})`}
          </button>
        ))}
      </div>
      {list.length === 0 ? <Empty>{t('p2.help.empty')}</Empty> : <div className="space-y-3">{list.map((h) => <HelpCard key={h.id} h={h} onToast={toast.show} />)}</div>}
      <Toast message={toast.message} />
    </>
  )
}

function HelpCard({ h, onToast }: { h: HelpRequest; onToast: (m: string) => void }) {
  const { t } = useTranslation()
  const req = useP2Request()
  const { data: funds } = useFunds()
  const [panel, setPanel] = useState<'decline' | 'give' | null>(null)
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState(h.amountNeeded ? String(h.amountNeeded / 100) : '')
  const [fund, setFund] = useState('general')
  const [error, setError] = useState<string | null>(null)
  const act = async (action: string, body?: unknown) => {
    setError(null)
    try {
      await req.mutateAsync({ path: `/help/${h.id}/${action}`, body })
      setPanel(null)
      onToast(t('common.saved'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{h.name} <Badge tone={tone[h.status]}>{t(`p2.help.status.${h.status}`)}</Badge></p>
          <p className="text-sm text-muted">{t(`p2.help.kinds.${h.kind}`)} · {h.village} · {date(h.date)}</p>
        </div>
        <a href={`tel:${h.phone}`} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-brand ring-1 ring-line"><Phone size={14} /> {h.phone}</a>
      </div>
      <p className="mt-3 whitespace-pre-line text-sm">{h.story}</p>
      <p className="mt-2 text-sm">
        {h.amountNeeded > 0 && <span className="font-medium">{t('p2.help.needed', { amount: money(h.amountNeeded) })}</span>}
        {h.helped && <span className="ml-2 font-medium text-brand">{t('p2.help.gave', { amount: money(h.helped.amount), date: date(h.helped.date) })}</span>}
      </p>
      {h.decisionNote && <p className="mt-1 text-xs text-muted">{t('p2.help.noteLabel')}: {h.decisionNote}</p>}
      {['new', 'reviewing', 'approved'].includes(h.status) && (
        <div className="-ml-2 mt-3 flex flex-wrap gap-1">
          {h.status === 'new' && <Button size="sm" variant="ghost" onClick={() => act('review')}>{t('p2.help.review')}</Button>}
          {h.status !== 'approved' && <Button size="sm" variant="ghost" onClick={() => act('approve')}>{t('p2.help.approve')}</Button>}
          <Button size="sm" variant="ghost" onClick={() => setPanel(panel === 'decline' ? null : 'decline')}>{t('p2.help.decline')}</Button>
          <Button size="sm" onClick={() => setPanel(panel === 'give' ? null : 'give')}>{t('p2.help.give')}</Button>
        </div>
      )}
      {panel === 'decline' && (
        <form onSubmit={(e) => { e.preventDefault(); void act('decline', { note }) }} className="mt-3 space-y-3 rounded-xl bg-paper p-3">
          <Field label={t('p2.help.reason')}><Input required value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <Button type="submit" size="sm" variant="danger" disabled={req.isPending}>{t('p2.help.decline')}</Button>
        </form>
      )}
      {panel === 'give' && (
        <form onSubmit={(e) => { e.preventDefault(); void act('helped', { amount: toPoisha(amount), fund, note: note || undefined }) }} className="mt-3 space-y-3 rounded-xl bg-paper p-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('common.amount') + ' (৳)'}><Input required type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
            <Field label={t('p2.help.fund')}>
              <Select value={fund} onChange={(e) => setFund(e.target.value)}>
                {(funds ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </Field>
          </div>
          <p className="text-xs text-muted">{t('p2.help.giveHelp')}</p>
          <Button type="submit" size="sm" disabled={req.isPending}>{t('common.save')}</Button>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
    </Card>
  )
}
