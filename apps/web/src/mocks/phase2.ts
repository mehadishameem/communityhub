import { http, HttpResponse, delay } from 'msw'
import type { Donor, HelpRequest, Meeting, Poll } from '../api/phase2'
import { db } from './db'

/**
 * Demo-only data and answers for the phase 2 features (blood donors, help requests, meetings,
 * polls). Kept apart from the main demo so it can be thrown away or replaced by the real API.
 */
const KEY = 'communityhub-demo-p2-v1'
const base = '/api/v1/communities/:slug'
const wait = () => delay(import.meta.env.MODE === 'test' ? 0 : 250)
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const bad = (message: string) => HttpResponse.json({ error: { code: 'validation', message } }, { status: 400 })
const session = () => {
  try {
    return JSON.parse(localStorage.getItem('communityhub-session') ?? 'null') as { name: string; role: string } | null
  } catch {
    return null
  }
}
const staff = () => ['owner', 'admin', 'treasurer'].includes(session()?.role ?? '')

type Raw = Omit<Donor, 'nextDate' | 'canGive'>
interface State {
  donors: Raw[]
  help: HelpRequest[]
  meetings: Meeting[]
  polls: (Omit<Poll, 'myVote' | 'totalVoters' | 'members'> & { votes: Record<string, string> })[]
  n: number
}

const seed = (): State => {
  const t = today()
  const d = (name: string, village: string, bloodGroup: Raw['bloodGroup'], daysAgo: number | null, phone: string, extra: Partial<Raw> = {}): Raw => ({
    id: `bd-${phone.slice(-4)}`, name, village, bloodGroup, phone, lastDonated: daysAgo === null ? '' : addDays(t, -daysAgo), available: true, status: 'active', note: '', ...extra,
  })
  return {
    n: 100,
    donors: [
      d('আব্দুল করিম', 'গুনাইঘর উত্তর', 'O+', 200, '01711000001'),
      d('মিজানুর রহমান', 'গুনাইঘর দক্ষিণ', 'O+', 40, '01711000002'),
      d('রাকিব হাসান', 'বড়শালঘর', 'A+', null, '01711000003'),
      d('নাসির উদ্দিন', 'গুনাইঘর উত্তর', 'B+', 120, '01711000004'),
      d('সুমাইয়া আক্তার', 'জাফরগঞ্জ', 'B+', 20, '01711000005'),
      d('তানভীর আহমেদ', 'গুনাইঘর দক্ষিণ', 'AB+', 300, '01711000006'),
      d('ফারহানা ইয়াসমিন', 'বড়শালঘর', 'O-', null, '01711000007'),
      d('জাহিদ হোসেন', 'গুনাইঘর উত্তর', 'A-', 95, '01711000008'),
      d('শরিফুল ইসলাম', 'জাফরগঞ্জ', 'B-', 150, '01711000009', { available: false, note: 'বিদেশে আছেন, মার্চে ফিরবেন' }),
      d('মাহমুদা খাতুন', 'গুনাইঘর দক্ষিণ', 'AB-', null, '01711000010'),
      d('ইমরান খান', 'বড়শালঘর', 'O+', 10, '01711000011'),
      d('রুবেল মিয়া', 'গুনাইঘর উত্তর', 'A+', 400, '01711000012', { status: 'pending' }),
    ],
    help: [
      { id: 'h1', name: 'রহিমা খাতুন', phone: '01822000001', village: 'গুনাইঘর দক্ষিণ', kind: 'medical', amountNeeded: 2500000, story: 'স্বামীর কিডনির ডায়ালাইসিস চলছে, প্রতি সপ্তাহে দুইবার। ওষুধ ও যাতায়াতের খরচ জোগাড় করতে পারছি না।', date: addDays(t, -2), status: 'new' },
      { id: 'h2', name: 'মোঃ সেলিম', phone: '01822000002', village: 'বড়শালঘর', kind: 'education', amountNeeded: 800000, story: 'মেয়ে এবার এইচএসসি পাস করেছে, বিশ্ববিদ্যালয়ে ভর্তির টাকা নেই।', date: addDays(t, -6), status: 'reviewing', decisionNote: 'সভাপতি বাড়ি গিয়ে দেখবেন' },
      { id: 'h3', name: 'আমেনা বেগম', phone: '01822000003', village: 'গুনাইঘর উত্তর', kind: 'housing', amountNeeded: 1500000, story: 'ঝড়ে ঘরের চাল উড়ে গেছে। টিন কিনতে সাহায্য দরকার।', date: addDays(t, -25), status: 'helped', helped: { amount: 1200000, date: addDays(t, -18), fund: 'relief' } },
      { id: 'h4', name: 'করিম উল্লাহ', phone: '01822000004', village: 'জাফরগঞ্জ', kind: 'food', amountNeeded: 300000, story: 'বয়স্ক মানুষ, কাজ করতে পারি না। মাসের বাজারের সাহায্য চাই।', date: addDays(t, -40), status: 'helped', helped: { amount: 300000, date: addDays(t, -35), fund: 'general' } },
    ],
    meetings: [
      { id: 'mt1', title: 'মাসিক সভা: ডিসেম্বর', date: addDays(t, 5), time: '15:00', place: 'গুনাইঘর প্রাথমিক বিদ্যালয়', agenda: '১. শীতবস্ত্র বিতরণের পরিকল্পনা\n২. নতুন রক্তদাতা তালিকা\n৩. ২০২৭ সালের বাজেট', attending: ['আব্দুল করিম', 'মিজানুর রহমান', 'নাসির উদ্দিন'] },
      { id: 'mt2', title: 'মাসিক সভা: নভেম্বর', date: addDays(t, -25), time: '15:00', place: 'গুনাইঘর প্রাথমিক বিদ্যালয়', agenda: '১. ঈদের উপহার হিসাব\n২. শিক্ষা সহায়তা', minutes: 'উপস্থিত ১৪ জন। শিক্ষা সহায়তা হিসেবে ৩ জন শিক্ষার্থীকে মাসে ৫০০ টাকা করে দেওয়ার সিদ্ধান্ত হয়েছে। পরের সভায় শীতবস্ত্রের তালিকা চূড়ান্ত হবে।', attending: [] },
    ],
    polls: [
      { id: 'p1', question: 'শীতবস্ত্র বিতরণ কবে হবে?', closes: addDays(t, 4), closed: false, options: [{ id: 'a', label: '২০ ডিসেম্বর (শুক্রবার)', votes: 9 }, { id: 'b', label: '২৭ ডিসেম্বর (শুক্রবার)', votes: 4 }, { id: 'c', label: 'জানুয়ারির প্রথম সপ্তাহ', votes: 1 }], votes: {} },
      { id: 'p2', question: 'মাসিক চাঁদা ২০২৭ থেকে কত হবে?', closes: addDays(t, -10), closed: true, options: [{ id: 'a', label: '৫০০ টাকা (আগের মতো)', votes: 11 }, { id: 'b', label: '৬০০ টাকা', votes: 5 }], votes: {} },
    ],
  }
}
let s: State = (() => {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as State
  } catch {
    /* fresh */
  }
  return seed()
})()
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* demo */
  }
}
export const resetPhase2 = () => {
  s = seed()
  save()
}

const view = (d: Raw): Donor => {
  const next = d.lastDonated ? addDays(d.lastDonated, 90) : ''
  const out: Donor = { ...d, nextDate: next, canGive: d.available && (!next || next <= today()) }
  if (!session()) delete out.phone
  if (!staff()) delete out.note
  return out
}
const pollView = (p: State['polls'][number]): Poll => {
  const me = session()?.name
  const extra = Object.values(p.votes)
  return {
    id: p.id, question: p.question, closes: p.closes, closed: p.closed || p.closes < today(),
    options: p.options.map((o) => ({ ...o, votes: o.votes + extra.filter((v) => v === o.id).length })),
    myVote: me ? p.votes[me] : undefined,
    totalVoters: p.options.reduce((n, o) => n + o.votes, 0) + extra.length,
    members: db.members.filter((m) => m.status === 'active').length,
  }
}
const nid = (p: string) => `${p}${++s.n}`

export const phase2Handlers = [
  // ---- Blood donors ----
  http.get(`${base}/blood/donors`, async () => {
    await wait()
    return HttpResponse.json(s.donors.filter((d) => staff() || d.status === 'active').map(view))
  }),
  http.post(`${base}/blood/donors`, async ({ request }) => {
    await wait()
    const b = (await request.json()) as Partial<Raw>
    if (!b.name?.trim()) return bad('Name is required')
    if (!/^01\d{9}$/.test(b.phone ?? '')) return bad('Enter an 11-digit mobile number')
    if (!b.bloodGroup) return bad('Choose a blood group')
    if (s.donors.some((d) => d.phone === b.phone)) return bad('This phone number is already on the donor list')
    const d: Raw = { id: nid('bd'), name: b.name.trim(), phone: b.phone!, village: b.village ?? '', bloodGroup: b.bloodGroup, lastDonated: b.lastDonated ?? '', available: b.available ?? true, note: b.note ?? '', status: staff() ? 'active' : 'pending' }
    s.donors.push(d)
    save()
    return HttpResponse.json(view(d), { status: 201 })
  }),
  http.post(`${base}/blood/donors/from-members`, async () => {
    await wait()
    const have = new Set(s.donors.map((d) => d.phone))
    const add = db.members.filter((m) => m.status === 'active' && m.bloodGroup && m.phone && !have.has(m.phone))
    for (const m of add) s.donors.push({ id: nid('bd'), name: m.name, phone: m.phone, village: m.village, bloodGroup: m.bloodGroup as Raw['bloodGroup'], lastDonated: '', available: true, note: '', status: 'active' })
    save()
    return HttpResponse.json({ added: add.length })
  }),
  http.post(`${base}/blood/donors/:id/donated`, async ({ params }) => {
    await wait()
    const d = s.donors.find((x) => x.id === params.id)
    if (!d) return bad('Donor not found')
    d.lastDonated = today()
    save()
    return HttpResponse.json(view(d))
  }),
  http.patch(`${base}/blood/donors/:id`, async ({ params, request }) => {
    await wait()
    const d = s.donors.find((x) => x.id === params.id)
    if (!d) return bad('Donor not found')
    Object.assign(d, (await request.json()) as Partial<Raw>)
    save()
    return HttpResponse.json(view(d))
  }),
  http.delete(`${base}/blood/donors/:id`, async ({ params }) => {
    await wait()
    s.donors = s.donors.filter((x) => x.id !== params.id)
    save()
    return HttpResponse.json({ ok: true })
  }),

  // ---- Help requests ----
  http.get(`${base}/help/stats`, async () => {
    await wait()
    const year = new Date().getFullYear()
    const done = s.help.filter((h) => h.helped && h.helped.date.startsWith(String(year)))
    return HttpResponse.json({ year, families: done.length, amount: done.reduce((n, h) => n + h.helped!.amount, 0) })
  }),
  http.get(`${base}/help`, async () => {
    await wait()
    if (!staff()) return HttpResponse.json({ error: { code: 'forbidden', message: 'Only the committee can see help requests' } }, { status: 403 })
    return HttpResponse.json([...s.help].sort((a, b) => b.date.localeCompare(a.date)))
  }),
  http.post(`${base}/help`, async ({ request }) => {
    await wait()
    const b = (await request.json()) as Partial<HelpRequest>
    if (!b.name?.trim()) return bad('Name is required')
    if (!/^01\d{9}$/.test(b.phone ?? '')) return bad('Enter an 11-digit mobile number')
    if (!b.story?.trim()) return bad('Please say what help is needed')
    const h: HelpRequest = { id: nid('h'), name: b.name.trim(), phone: b.phone!, village: b.village ?? '', kind: b.kind ?? 'other', amountNeeded: b.amountNeeded ?? 0, story: b.story.trim(), date: today(), status: 'new' }
    s.help.push(h)
    save()
    return HttpResponse.json({ id: h.id, status: h.status }, { status: 201 })
  }),
  http.post(`${base}/help/:id/:action`, async ({ params, request }) => {
    await wait()
    const h = s.help.find((x) => x.id === params.id)
    if (!h) return bad('Request not found')
    const b = (await request.json().catch(() => ({}))) as { note?: string; amount?: number; fund?: string }
    if (params.action === 'review') h.status = 'reviewing'
    if (params.action === 'approve') h.status = 'approved'
    if (params.action === 'decline') {
      if (!b.note?.trim()) return bad('Write why')
      h.status = 'declined'
    }
    if (params.action === 'helped') {
      if (!b.amount || b.amount <= 0) return bad('Amount is required')
      h.status = 'helped'
      h.helped = { amount: b.amount, date: today(), fund: b.fund ?? 'general' }
      // The money given goes into the accounts as an expense, like any other spending.
      db.expenses.push({ id: `e-help-${h.id}`, title: `সহায়তা: ${h.name}`, amount: b.amount, date: today(), category: 'Relief', fund: b.fund ?? 'general', description: h.story.slice(0, 120), createdBy: session()?.name ?? '' } as never)
    }
    if (b.note) h.decisionNote = b.note
    save()
    return HttpResponse.json(h)
  }),

  // ---- Meetings ----
  http.get(`${base}/meetings`, async () => {
    await wait()
    return HttpResponse.json([...s.meetings].sort((a, b) => b.date.localeCompare(a.date)))
  }),
  http.post(`${base}/meetings`, async ({ request }) => {
    await wait()
    const b = (await request.json()) as Partial<Meeting>
    if (!b.title?.trim() || !b.date) return bad('Title and date are required')
    const m: Meeting = { id: nid('mt'), title: b.title.trim(), date: b.date, time: b.time ?? '', place: b.place ?? '', agenda: b.agenda ?? '', attending: [] }
    s.meetings.push(m)
    save()
    return HttpResponse.json(m, { status: 201 })
  }),
  http.patch(`${base}/meetings/:id`, async ({ params, request }) => {
    await wait()
    const m = s.meetings.find((x) => x.id === params.id)
    if (!m) return bad('Meeting not found')
    Object.assign(m, (await request.json()) as Partial<Meeting>)
    save()
    return HttpResponse.json(m)
  }),
  http.post(`${base}/meetings/:id/attend`, async ({ params }) => {
    await wait()
    const m = s.meetings.find((x) => x.id === params.id)
    const me = session()?.name
    if (!m || !me) return bad('Please log in')
    m.attending = m.attending.includes(me) ? m.attending.filter((x) => x !== me) : [...m.attending, me]
    save()
    return HttpResponse.json(m)
  }),

  // ---- Polls ----
  http.get(`${base}/polls`, async () => {
    await wait()
    return HttpResponse.json(s.polls.map(pollView))
  }),
  http.post(`${base}/polls`, async ({ request }) => {
    await wait()
    const b = (await request.json()) as { question?: string; options?: string[]; closes?: string }
    const opts = (b.options ?? []).map((o) => o.trim()).filter(Boolean)
    if (!b.question?.trim() || opts.length < 2) return bad('A question and at least two choices are needed')
    s.polls.unshift({ id: nid('p'), question: b.question.trim(), closes: b.closes || addDays(today(), 7), closed: false, options: opts.map((label, i) => ({ id: String.fromCharCode(97 + i), label, votes: 0 })), votes: {} })
    save()
    return HttpResponse.json({ ok: true }, { status: 201 })
  }),
  http.post(`${base}/polls/:id/vote`, async ({ params, request }) => {
    await wait()
    const p = s.polls.find((x) => x.id === params.id)
    const me = session()?.name
    if (!p || !me) return bad('Please log in to vote')
    if (p.closed || p.closes < today()) return bad('Voting has closed')
    const { option } = (await request.json()) as { option: string }
    p.votes[me] = option
    save()
    return HttpResponse.json(pollView(p))
  }),
  http.post(`${base}/polls/:id/close`, async ({ params }) => {
    await wait()
    const p = s.polls.find((x) => x.id === params.id)
    if (p) p.closed = true
    save()
    return HttpResponse.json({ ok: true })
  }),
]
