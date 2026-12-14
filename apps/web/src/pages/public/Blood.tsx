import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Droplet, HeartHandshake, Pencil, Phone, Plus, Trash2, UserPlus } from 'lucide-react'
import { useCommunity, useSlug } from '../../api/hooks'
import { BLOOD_GROUPS, type BloodGroup, type Donor, useDonors, useDonorRequest } from '../../api/blood'
import { ApiError } from '../../api/client'
import { can, useSession } from '../../lib/session'
import { useToast } from '../../lib/useToast'
import { date, num } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, SectionTitle, Select, Textarea, Toast } from '../../components/ui'

/**
 * The blood donor list. Everyone sees names, groups and who can give now; phones only for
 * logged-in members; the committee also approves new names, records donations and edits.
 */
export default function Blood({ inDashboard = false }: { inDashboard?: boolean }) {
  const { t } = useTranslation()
  const { data: c } = useCommunity()
  const { session } = useSession()
  const staff = can(session, 'members.manage')
  const { data, isLoading } = useDonors({ live: staff })
  const req = useDonorRequest()
  const toast = useToast()
  const qc = useQueryClient()
  const slug = useSlug()
  // Which changes are being saved right now (e.g. "delete:<id>"), so their buttons and rows show it.
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const isBusy = (k: string) => busy.has(k)
  const [group, setGroup] = useState<BloodGroup | ''>('')
  const [now, setNow] = useState(false)
  const [offer, setOffer] = useState(false)
  const [editing, setEditing] = useState<Donor | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  const list = (data ?? []).filter((d) => (!group || d.bloodGroup === group) && (!now || d.canGive))
  const pending = list.filter((d) => d.status === 'pending')
  const active = list.filter((d) => d.status === 'active')
  const counts = Object.fromEntries(BLOOD_GROUPS.map((g) => [g, (data ?? []).filter((d) => d.status === 'active' && d.bloodGroup === g && d.canGive).length]))

  /**
   * Sends one change. While it is saved, `key` marks its button and row as busy. `guess`, where it
   * is safe, shows the result straight away and is undone if the server refuses.
   */
  const act = async (key: string, path: string, method = 'POST', body?: unknown, ok?: string | ((r: unknown) => string), guess?: (list: Donor[]) => Donor[]) => {
    if (busy.has(key)) return
    setBusy((b) => new Set(b).add(key))
    const qk = [slug, 'donors']
    const before = qc.getQueryData<Donor[]>(qk)
    if (guess && before) {
      await qc.cancelQueries({ queryKey: qk })
      qc.setQueryData(qk, guess(before))
    }
    try {
      const r = await req.mutateAsync({ path, method, body })
      if (ok) toast.show(typeof ok === 'function' ? ok(r) : ok)
    } catch (err) {
      if (guess && before) qc.setQueryData(qk, before)
      toast.show(err instanceof ApiError ? err.message : t('common.error'))
    } finally {
      setBusy((b) => {
        const n = new Set(b)
        n.delete(key)
        return n
      })
    }
  }

  return (
    <div className={inDashboard ? '' : 'mx-auto max-w-5xl px-4 py-10'}>
      <SectionTitle
        title={t('blood.title')}
        subtitle={t('blood.subtitle')}
        action={
          <div className="flex flex-wrap gap-2">
            {staff && <Button variant="secondary" busy={isBusy('from-members')} onClick={() => act('from-members', '/blood/donors/from-members', 'POST', undefined, (r) => t('blood.fromMembersDone', { n: num((r as { added: number }).added) }))}><UserPlus size={16} /> {t('blood.fromMembers')}</Button>}
            <Button onClick={() => (staff ? setEditing({ id: '', name: '', phone: '', village: '', bloodGroup: 'O+', lastDonated: '', nextDate: '', available: true, canGive: true, status: 'active' }) : setOffer(true))}>
              <Plus size={16} /> {staff ? t('common.add') : t('blood.offer')}
            </Button>
          </div>
        }
      />

      {/* Group picker: each shows how many can give now. */}
      <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-9">
        <button onClick={() => setGroup('')} className={cn('rounded-xl px-2 py-2.5 text-sm font-medium ring-1', !group ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{t('blood.all')}</button>
        {BLOOD_GROUPS.map((g) => (
          <button key={g} onClick={() => setGroup(g === group ? '' : g)} className={cn('rounded-xl px-2 py-2 text-center ring-1', group === g ? 'bg-accent text-white ring-accent' : 'bg-white ring-line')}>
            <span className="block text-base font-semibold">{g}</span>
            <span className={cn('block text-[11px]', group === g ? 'text-white/85' : 'text-muted')}>{num(counts[g] ?? 0)} ✓</span>
          </button>
        ))}
      </div>
      <label className="mb-5 flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-brand" checked={now} onChange={(e) => setNow(e.target.checked)} /> {t('blood.canGiveOnly')}
        <span className="ml-auto text-xs text-muted">{t('blood.rule')}</span>
      </label>

      {!session && c && (
        <Card className="mb-5 flex flex-wrap items-center gap-3 bg-accent-soft/60">
          <HeartHandshake className="text-accent" />
          <p className="min-w-0 flex-1 text-sm">{t('blood.callCommittee')}<span className="block text-xs text-muted">{t('blood.phoneHidden')}</span></p>
          {c.contact.phones[0] && <a href={`tel:${c.contact.phones[0].number}`} className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white"><Phone size={16} /> {t('blood.call')}</a>}
        </Card>
      )}

      {isLoading ? (
        <Loading variant="list" />
      ) : (
        <>
          {staff && pending.length > 0 && (
            <div className="mb-5 space-y-2">
              {pending.map((d) => (
                <Card key={d.id} className={cn('flex flex-wrap items-center gap-3 ring-amber-300', (isBusy(`delete:${d.id}`) || isBusy(`approve:${d.id}`)) && 'row-busy')}>
                  <GroupDot g={d.bloodGroup} />
                  <div className="min-w-0 flex-1">
                    <p className="wrap-any font-semibold">{d.name} <Badge tone="amber">{t('blood.pending')}</Badge></p>
                    <p className="wrap-any text-sm text-muted">{d.village} · {d.phone}</p>
                  </div>
                  <div className="basis-full sm:hidden" />
                  <Button size="sm" variant="ghost" className="ml-auto sm:ml-0" busy={isBusy(`delete:${d.id}`)} onClick={() => act(`delete:${d.id}`, `/blood/donors/${d.id}`, 'DELETE')}>{t('blood.remove')}</Button>
                  <Button size="sm" busy={isBusy(`approve:${d.id}`)} onClick={() => act(`approve:${d.id}`, `/blood/donors/${d.id}`, 'PATCH', { status: 'active' }, t('common.saved'))}>{t('blood.approve')}</Button>
                </Card>
              ))}
            </div>
          )}
          {active.length === 0 ? (
            <Empty>{t('blood.empty')}</Empty>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {active.map((d) => (
                <li key={d.id}>
                  <Card className={cn('flex flex-wrap items-start gap-3 p-4', isBusy(`delete:${d.id}`) && 'row-busy')}>
                    <GroupDot g={d.bloodGroup} />
                    <div className="min-w-0 flex-1">
                      <p className="wrap-any font-semibold">{d.name}</p>
                      <p className="wrap-any text-sm text-muted">{d.village}</p>
                      <p className="mt-1.5 text-xs">
                        {!d.available ? <Badge>{t('blood.notNow')}</Badge> : d.canGive ? <Badge tone="green">{t('blood.canGive')}</Badge> : <Badge tone="amber">{t('blood.wait', { date: date(d.nextDate) })}</Badge>}
                        <span className="ml-2 text-muted">{d.lastDonated ? t('blood.last', { date: date(d.lastDonated) }) : t('blood.never')}</span>
                      </p>
                      {staff && d.note && <p className="mt-1 text-xs text-muted">{d.note}</p>}
                    </div>
                    {d.phone && (
                      <a href={`tel:${d.phone}`} aria-label={`${t('blood.call')} ${d.name}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"><Phone size={18} /></a>
                    )}
                    {staff && (
                        <div className="-mb-1 flex basis-full flex-wrap items-center border-t border-line/70 pt-2">
                          <Button size="sm" variant="ghost" busy={isBusy(`donated:${d.id}`)} onClick={() => act(`donated:${d.id}`, `/blood/donors/${d.id}/donated`, 'POST', {}, t('blood.donatedDone', { name: d.name, date: date(plus90()) }), (list) => list.map((x) => (x.id === d.id ? { ...x, lastDonated: today(), nextDate: plus90(), canGive: false } : x)))}><Droplet size={14} /> {t('blood.donated')}</Button>
                          <Button size="sm" variant="ghost" aria-label={t('blood.edit')} onClick={() => setEditing(d)}><Pencil size={14} /></Button>
                          {removing === d.id ? (
                            <Button size="sm" variant="danger" onClick={() => { setRemoving(null); void act(`delete:${d.id}`, `/blood/donors/${d.id}`, 'DELETE', undefined, t('blood.removed')) }}>{t('blood.confirmRemove', { name: d.name })}</Button>
                          ) : (
                            <Button size="sm" variant="ghost" aria-label={t('blood.remove')} onClick={() => setRemoving(d.id)}><Trash2 size={14} /></Button>
                          )}
                        </div>
                      )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <OfferForm open={offer} onClose={() => setOffer(false)} onDone={() => { setOffer(false); toast.show(t('blood.thanks')) }} />
      {editing && <EditForm donor={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); toast.show(t('common.saved')) }} />}
      <Toast message={toast.message} />
    </div>
  )
}

/** A short message in the page's language for a refused donor form. */
function formError(err: unknown, t: (k: string) => string) {
  if (!(err instanceof ApiError)) return t('common.error')
  if (err.status === 409) return t('blood.errDuplicate')
  if (err.status === 429) return t('blood.errTooMany')
  if (err.fields?.phone) return t('blood.errPhone')
  if (err.fields?.name) return t('blood.errName')
  if (err.fields?.lastDonated) return t('blood.errDate')
  if (err.status === 400) return t('blood.errCheck')
  return err.message
}

const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)

const plus90 = () => {
  const d = new Date(Date.now() + 6 * 3600_000)
  d.setUTCDate(d.getUTCDate() + 90)
  return d.toISOString().slice(0, 10)
}

function GroupDot({ g }: { g: string }) {
  return <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft font-display text-lg font-semibold text-accent">{g}</span>
}

type Form = { name: string; phone: string; village: string; bloodGroup: BloodGroup; lastDonated: string; available: boolean; note: string }

function DonorFields({ form, set, staff }: { form: Form; set: (f: Form) => void; staff: boolean }) {
  const { t } = useTranslation()
  return (
    <>
      <Field label={t('common.name')}><Input required maxLength={100} value={form.name} onChange={(e) => set({ ...form, name: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('common.phone')}><Input required inputMode="tel" placeholder="01XXXXXXXXX" value={form.phone} onChange={(e) => set({ ...form, phone: e.target.value })} /></Field>
        <Field label={t('members.blood')}>
          <Select value={form.bloodGroup} onChange={(e) => set({ ...form, bloodGroup: e.target.value as BloodGroup })}>
            {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
          </Select>
        </Field>
      </div>
      <Field label={t('donate.village')}><Input maxLength={100} value={form.village} onChange={(e) => set({ ...form, village: e.target.value })} /></Field>
      <Field label={t('blood.lastDonated')}><Input type="date" max={today()} value={form.lastDonated} onChange={(e) => set({ ...form, lastDonated: e.target.value })} /></Field>
      {staff && (
        <>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand" checked={form.available} onChange={(e) => set({ ...form, available: e.target.checked })} /> {t('blood.available')}</label>
          <Field label={t('blood.note')}><Textarea value={form.note} onChange={(e) => set({ ...form, note: e.target.value })} /></Field>
        </>
      )}
    </>
  )
}

function OfferForm({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const req = useDonorRequest()
  const blank: Form = { name: '', phone: '', village: '', bloodGroup: 'O+', lastDonated: '', available: true, note: '' }
  const [form, setForm] = useState(blank)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await req.mutateAsync({ path: '/blood/donors', body: form })
      setForm(blank)
      onDone()
    } catch (err) {
      setError(formError(err, t))
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('blood.offerTitle')}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">{t('blood.offerHelp')}</p>
        <DonorFields form={form} set={setForm} staff={false} />
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Button type="submit" className="w-full" busy={req.isPending}>{req.isPending ? t('common.working') : t('common.submit')}</Button>
      </form>
    </Modal>
  )
}

function EditForm({ donor, onClose, onDone }: { donor: Donor; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const req = useDonorRequest()
  const [form, setForm] = useState<Form>({ name: donor.name, phone: donor.phone ?? '', village: donor.village, bloodGroup: donor.bloodGroup, lastDonated: donor.lastDonated, available: donor.available, note: donor.note ?? '' })
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await req.mutateAsync(donor.id ? { path: `/blood/donors/${donor.id}`, method: 'PATCH', body: form } : { path: '/blood/donors', body: form })
      onDone()
    } catch (err) {
      setError(formError(err, t))
    }
  }
  return (
    <Modal open onClose={onClose} title={t('blood.edit')}>
      <form onSubmit={submit} className="space-y-4">
        <DonorFields form={form} set={setForm} staff />
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Button type="submit" className="w-full" busy={req.isPending}>{req.isPending ? t('common.working') : t('common.save')}</Button>
      </form>
    </Modal>
  )
}
