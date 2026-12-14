import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, Check, Clock, MapPin, Plus, Vote } from 'lucide-react'
import { type Meeting, type Poll, useMeetings, usePolls, useP2Request } from '../../api/phase2'
import { ApiError } from '../../api/client'
import { can, useSession } from '../../lib/session'
import { useToast } from '../../lib/useToast'
import { date, num, pct } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, SectionTitle, Textarea, Toast } from '../../components/ui'

const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)

/** Meetings (with "I'm coming" and decisions) and polls (one vote per member, results shown). */
export default function Events({ inDashboard = false }: { inDashboard?: boolean }) {
  const { t } = useTranslation()
  const { session } = useSession()
  const staff = can(session, 'members.manage')
  const meetings = useMeetings()
  const polls = usePolls()
  const toast = useToast()
  const [newMeeting, setNewMeeting] = useState(false)
  const [newPoll, setNewPoll] = useState(false)
  const upcoming = (meetings.data ?? []).filter((m) => m.date >= today()).reverse()
  const past = (meetings.data ?? []).filter((m) => m.date < today())

  return (
    <div className={inDashboard ? '' : 'mx-auto max-w-4xl px-4 py-10'}>
      <SectionTitle
        title={t('p2.events.title')}
        subtitle={t('p2.events.subtitle')}
        action={staff && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setNewPoll(true)}><Vote size={16} /> {t('p2.events.newPoll')}</Button>
            <Button onClick={() => setNewMeeting(true)}><Plus size={16} /> {t('p2.events.newMeeting')}</Button>
          </div>
        )}
      />

      <h2 className="mb-3 font-semibold">{t('p2.events.upcoming')}</h2>
      {meetings.isLoading ? <Loading variant="card" /> : upcoming.length ? (
        <div className="mb-8 space-y-3">{upcoming.map((m) => <MeetingCard key={m.id} m={m} staff={staff} onToast={toast.show} />)}</div>
      ) : <div className="mb-8"><Empty>{t('p2.events.noMeetings')}</Empty></div>}

      <h2 className="mb-3 font-semibold">{t('p2.events.polls')}</h2>
      {polls.isLoading ? <Loading variant="card" /> : polls.data?.length ? (
        <div className="mb-8 grid gap-3 sm:grid-cols-2">{polls.data.map((p) => <PollCard key={p.id} p={p} staff={staff} onToast={toast.show} />)}</div>
      ) : <div className="mb-8"><Empty>{t('p2.events.noPolls')}</Empty></div>}

      {past.length > 0 && (
        <>
          <h2 className="mb-3 font-semibold">{t('p2.events.past')}</h2>
          <div className="space-y-3">{past.map((m) => <MeetingCard key={m.id} m={m} staff={staff} onToast={toast.show} />)}</div>
        </>
      )}

      {newMeeting && <MeetingForm onClose={() => setNewMeeting(false)} onDone={() => { setNewMeeting(false); toast.show(t('common.saved')) }} />}
      {newPoll && <PollForm onClose={() => setNewPoll(false)} onDone={() => { setNewPoll(false); toast.show(t('common.saved')) }} />}
      <Toast message={toast.message} />
    </div>
  )
}

function MeetingCard({ m, staff, onToast }: { m: Meeting; staff: boolean; onToast: (s: string) => void }) {
  const { t } = useTranslation()
  const { session } = useSession()
  const req = useP2Request()
  const [writing, setWriting] = useState(false)
  const [minutes, setMinutes] = useState(m.minutes ?? '')
  const isPast = m.date < today()
  const going = !!session && m.attending.includes(session.name)
  const save = async (path: string, method: string, body?: unknown) => {
    try {
      await req.mutateAsync({ path, method, body })
      setWriting(false)
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  return (
    <Card>
      <div className="flex gap-4">
        <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
          <CalendarDays size={16} />
          <span className="mt-1 text-xs font-semibold">{date(m.date).split(' ').slice(0, 2).join(' ')}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{m.title}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
            {m.time && <span className="inline-flex items-center gap-1"><Clock size={13} /> {m.time}</span>}
            {m.place && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {m.place}</span>}
          </p>
          {m.agenda && (
            <div className="mt-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">{t('p2.events.agenda')}</p>
              <p className="mt-1 whitespace-pre-line text-sm">{m.agenda}</p>
            </div>
          )}
          {m.minutes && !writing && (
            <div className="mt-3 rounded-xl bg-paper p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">{t('p2.events.minutes')}</p>
              <p className="mt-1 whitespace-pre-line text-sm">{m.minutes}</p>
            </div>
          )}
          {writing && (
            <form onSubmit={(e) => { e.preventDefault(); void save(`/meetings/${m.id}`, 'PATCH', { minutes }) }} className="mt-3 space-y-2">
              <Textarea rows={4} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              <Button type="submit" size="sm" disabled={req.isPending}>{t('common.save')}</Button>
            </form>
          )}
          <div className="-ml-2 mt-3 flex flex-wrap items-center gap-2">
            {!isPast && (session ? (
              <Button size="sm" variant={going ? 'primary' : 'secondary'} className="ml-2" onClick={() => save(`/meetings/${m.id}/attend`, 'POST')}>
                {going ? <><Check size={14} /> {t('p2.events.going')}</> : t('p2.events.going')}
              </Button>
            ) : <span className="ml-2 text-xs text-muted">{t('p2.events.loginToRsvp')}</span>)}
            {!isPast && m.attending.length > 0 && <span className="text-sm text-muted">{t('p2.events.attending', { n: num(m.attending.length) })}</span>}
            {staff && isPast && !writing && <Button size="sm" variant="ghost" onClick={() => setWriting(true)}>{t('p2.events.addMinutes')}</Button>}
          </div>
        </div>
      </div>
    </Card>
  )
}

function PollCard({ p, staff, onToast }: { p: Poll; staff: boolean; onToast: (s: string) => void }) {
  const { t } = useTranslation()
  const { session } = useSession()
  const req = useP2Request()
  const [changing, setChanging] = useState(false)
  const showResults = p.closed || (!!p.myVote && !changing) || staff
  const canVote = !!session && !p.closed && (!p.myVote || changing)
  const vote = async (option: string) => {
    try {
      await req.mutateAsync({ path: `/polls/${p.id}/vote`, body: { option } })
      setChanging(false)
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  const top = Math.max(...p.options.map((o) => o.votes))
  return (
    <Card>
      <p className="font-semibold">{p.question}</p>
      <p className="mb-3 mt-0.5 text-xs text-muted">{p.closed ? <Badge>{t('p2.events.closed')}</Badge> : t('p2.events.closesOn', { date: date(p.closes) })}</p>
      <ul className="space-y-2">
        {p.options.map((o) => {
          const share = pct(o.votes, p.totalVoters)
          return (
            <li key={o.id}>
              {canVote ? (
                <button onClick={() => vote(o.id)} disabled={req.isPending} className={cn('w-full rounded-xl px-3 py-2.5 text-left text-sm ring-1 transition hover:bg-paper', p.myVote === o.id ? 'ring-brand' : 'ring-line')}>{o.label}</button>
              ) : (
                <div className="relative overflow-hidden rounded-xl px-3 py-2.5 text-sm ring-1 ring-line">
                  {showResults && <div className={cn('absolute inset-y-0 left-0', o.votes === top && p.closed ? 'bg-brand-soft' : 'bg-paper-2')} style={{ width: `${share}%` }} />}
                  <span className="relative flex justify-between gap-2">
                    <span>{p.myVote === o.id && <Check size={13} className="mr-1 inline text-brand" />}{o.label}</span>
                    {showResults && <span className="tabular-nums text-muted">{num(share)}%</span>}
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        {t('p2.events.turnout', { n: num(p.totalVoters), m: num(p.members) })}
        {!session && !p.closed && <span>· {t('p2.events.loginToVote')}</span>}
        {p.myVote && !p.closed && !changing && <button className="font-medium text-brand" onClick={() => setChanging(true)}>{t('p2.events.change')}</button>}
        {staff && !p.closed && <button className="ml-auto font-medium text-accent" onClick={() => req.mutate({ path: `/polls/${p.id}/close` })}>{t('p2.events.close')}</button>}
      </p>
    </Card>
  )
}

function MeetingForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const req = useP2Request()
  const [f, setF] = useState({ title: '', date: today(), time: '15:00', place: '', agenda: '' })
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await req.mutateAsync({ path: '/meetings', body: f })
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  return (
    <Modal open onClose={onClose} title={t('p2.events.newMeeting')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('p2.events.title_')}><Input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('p2.events.date')}><Input required type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={t('p2.events.time')}><Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
        </div>
        <Field label={t('p2.events.place')}><Input value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></Field>
        <Field label={t('p2.events.agenda')}><Textarea rows={4} value={f.agenda} onChange={(e) => setF({ ...f, agenda: e.target.value })} /></Field>
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Button type="submit" className="w-full" disabled={req.isPending}>{t('common.save')}</Button>
      </form>
    </Modal>
  )
}

function PollForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation()
  const req = useP2Request()
  const week = new Date(Date.now() + 6 * 3600_000 + 7 * 86400_000).toISOString().slice(0, 10)
  const [f, setF] = useState({ question: '', choices: '', closes: week })
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await req.mutateAsync({ path: '/polls', body: { question: f.question, options: f.choices.split('\n'), closes: f.closes } })
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'))
    }
  }
  return (
    <Modal open onClose={onClose} title={t('p2.events.newPoll')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('p2.events.question')}><Input required value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} /></Field>
        <Field label={t('p2.events.choices')}><Textarea required rows={4} value={f.choices} onChange={(e) => setF({ ...f, choices: e.target.value })} /></Field>
        <Field label={t('p2.events.closes')}><Input type="date" value={f.closes} onChange={(e) => setF({ ...f, closes: e.target.value })} /></Field>
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <Button type="submit" className="w-full" disabled={req.isPending}>{t('common.save')}</Button>
      </form>
    </Modal>
  )
}
