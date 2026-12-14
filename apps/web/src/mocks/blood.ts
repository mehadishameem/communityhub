import { asciiDigits } from '../lib/validate'
import { http, HttpResponse, delay } from 'msw'
import type { Donor } from '../api/blood'
import { db } from './db'

/** Demo and test answers for the blood donor list (kept in this browser). */
const KEY = 'communityhub-demo-blood-v1'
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
const staff = () => ['owner', 'admin'].includes(session()?.role ?? '')

type Raw = Omit<Donor, 'nextDate' | 'canGive'>
interface State {
  donors: Raw[]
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
export const resetBlood = () => {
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
const nid = (p: string) => `${p}${++s.n}`

export const bloodHandlers = [
  // ---- Blood donors ----
  http.get(`${base}/blood/donors`, async () => {
    await wait()
    return HttpResponse.json(s.donors.filter((d) => staff() || d.status === 'active').map(view))
  }),
  http.post(`${base}/blood/donors`, async ({ request }) => {
    await wait()
    const b = (await request.json()) as Partial<Raw>
    if (!b.name?.trim()) return bad('Name is required')
    // Like the real server: Bangla digits count as 0-9.
    b.phone = asciiDigits(b.phone ?? '').replace(/\D/g, '')
    if (!/^01\d{9}$/.test(b.phone)) return bad('Enter an 11-digit mobile number')
    if (!b.bloodGroup) return bad('Choose a blood group')
    if (s.donors.some((d) => d.phone === b.phone)) return HttpResponse.json({ error: { code: 'conflict', message: 'This phone number is already on the donor list' } }, { status: 409 })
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
]
