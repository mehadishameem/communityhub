import { http, HttpResponse, delay } from 'msw'
import type { Campaign, TeamMember, Community, Expense, Member, Notice, Payment, Donation, Pledge } from '../api/types'
import { db, fundBalances, newId, resetDb, save, summary } from './db'
import { bloodHandlers, resetBlood } from './blood'

const base = '/api/v1/communities/:slug'

const notFound = () => HttpResponse.json({ error: { code: 'not_found', message: 'Community not found' } }, { status: 404 })
const bad = (message: string, fields?: Record<string, string>) =>
  HttpResponse.json({ error: { code: 'validation', message, fields } }, { status: 400 })

const guard = (slug: unknown) => slug === db.community.slug
const digits = (v?: string) => (v ?? '').replace(/\D/g, '')
/** Prototype only: the reset code that would arrive by email. */
export const DEMO_CODE = '123456'

/** Give a newly active member a number and, if permanent, this month's due. */
const activate = (member: Member) => {
  member.status = 'active'
  if (!member.memberNo) {
    const n = db.members.filter((m) => m.memberNo).length + 1
    member.memberNo = `${db.community.logoText}-${String(n).padStart(3, '0')}`
  }
  if (member.type === 'permanent') {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1
    const id = `d-${member.id}-${year}-${month}`
    if (!db.dues.some((d) => d.id === id))
      db.dues.push({ id, memberId: member.id, year, month, amount: db.community.monthlyDue, status: 'due' })
  }
}

/** A little latency so loading states are visible in the prototype. */
const wait = () => delay(import.meta.env.MODE === 'test' ? 0 : 250)

/** Demo only: the history was cleared in this browser session. */
let activityCleared = false
const undoneActivity = new Set<string>()

export const handlers = [
  http.get(`${base}/public`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json(db.community)
  }),

  http.patch(`${base}/settings`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const patch = (await request.json()) as Partial<Community>
    db.community = { ...db.community, ...patch, slug: db.community.slug }
    save()
    return HttpResponse.json(db.community)
  }),

  // Demo only: the real server sends an Excel workbook with 10 sheets; here just the members as CSV.
  http.get(`${base}/export.xlsx`, async () => {
    await delay(300)
    const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [['memberNo', 'name', 'phone', 'village', 'type', 'status'], ...db.members.map((m) => [m.memberNo, m.name, m.phone, m.village, m.type, m.status])]
    const csv = '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
    return new HttpResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="demo-members.csv"' } })
  }),
  http.get(`${base}/members`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json(db.members)
  }),

  /** Admins add members directly; the public "join" form sends status: 'pending'. */
  http.post(`${base}/members`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Member>
    if (!body.name?.trim()) return bad('Name is required', { name: 'required' })
    if (body.status === 'pending' && !body.phone?.trim()) return bad('Phone is required', { phone: 'required' })
    const member: Member = {
      id: newId('m'),
      memberNo: '',
      name: body.name.trim(),
      phone: body.phone ?? '',
      village: body.village ?? '',
      bloodGroup: body.bloodGroup ?? '',
      type: body.type ?? 'permanent',
      joinedAt: new Date().toISOString().slice(0, 10),
      status: body.status === 'pending' ? 'pending' : 'active',
    }
    if (member.status === 'active') activate(member)
    db.members.push(member)
    save()
    return HttpResponse.json(member, { status: 201 })
  }),

  http.patch(`${base}/members/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const member = db.members.find((m) => m.id === params.id)
    if (!member) return notFound()
    const body = (await request.json()) as Partial<Member>
    const wasActive = member.status === 'active'
    Object.assign(member, { ...body, id: member.id })
    if (!wasActive && member.status === 'active') activate(member)
    save()
    return HttpResponse.json(member)
  }),

  http.delete(`${base}/members/:id`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const i = db.members.findIndex((m) => m.id === params.id)
    if (i < 0) return notFound()
    db.members.splice(i, 1)
    save()
    return HttpResponse.json({ ok: true })
  }),

  http.get(`${base}/dues`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const url = new URL(request.url)
    const year = Number(url.searchParams.get('year') ?? 0)
    const month = Number(url.searchParams.get('month') ?? 0)
    const memberId = url.searchParams.get('memberId')
    const status = url.searchParams.get('status')
    return HttpResponse.json(
      db.dues
        .filter((d) => (!year || d.year === year) && (!month || d.month === month) && (!memberId || d.memberId === memberId) && (!status || d.status === status))
        .sort((a, b) => a.year - b.year || a.month - b.month),
    )
  }),

  http.get(`${base}/payments`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const memberId = url.searchParams.get('memberId')
    return HttpResponse.json(
      db.payments
        .filter((p) => (!status || p.status === status) && (!memberId || p.memberId === memberId))
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    )
  }),

  http.post(`${base}/payments`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Payment> & { asMember?: boolean }
    if (!body.memberId) return bad('Member is required', { memberId: 'required' })
    if (!body.dueIds?.length) return bad('Choose at least one month', { dueIds: 'required' })
    if (body.asMember && body.method && body.method !== 'cash' && body.method !== 'bank' && !body.txnRef?.trim())
      return bad('Transaction ID is required for mobile payments', { txnRef: 'required' })
    const dues = db.dues.filter((d) => body.dueIds!.includes(d.id) && d.status === 'due')
    if (!dues.length) return bad('Those months are already paid')
    const payment: Payment = {
      id: newId('p'),
      memberId: body.memberId,
      dueIds: dues.map((d) => d.id),
      amount: dues.reduce((s, d) => s + d.amount, 0),
      method: body.method ?? 'cash',
      txnRef: body.txnRef ?? '',
      status: body.asMember ? 'submitted' : 'approved',
      fund: body.fund ?? 'general',
      paidAt: body.paidAt ?? new Date().toISOString().slice(0, 10),
      recordedBy: body.recordedBy ?? 'Treasurer',
    }
    if (payment.status === 'approved') dues.forEach((d) => (d.status = 'paid'))
    db.payments.push(payment)
    save()
    return HttpResponse.json(payment, { status: 201 })
  }),

  http.post(`${base}/payments/:id/:action`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const payment = db.payments.find((p) => p.id === params.id)
    if (!payment) return notFound()
    if (params.action === 'reverse') {
      const reason = (((await request.json().catch(() => ({}))) as { reason?: string }).reason ?? '').trim()
      if (payment.status !== 'approved') return bad('Only a confirmed payment can be reversed')
      if (reason.length < 3) return bad('Write why (at least a few words)', { reason: 'required' })
      db.dues = db.dues.filter((d) => !(payment.dueIds.includes(d.id) && d.advance))
      db.dues.filter((d) => payment.dueIds.includes(d.id) && d.status === 'paid').forEach((d) => (d.status = 'due'))
      payment.status = 'reversed'
      payment.reverseReason = reason
      save()
      return HttpResponse.json(payment)
    }
    if (payment.status !== 'submitted') return bad('Payment is not waiting for approval')
    if (params.action === 'approve') {
      payment.status = 'approved'
      db.dues.filter((d) => payment.dueIds.includes(d.id)).forEach((d) => (d.status = 'paid'))
    } else if (params.action === 'reject') {
      payment.status = 'rejected'
    } else return bad('Unknown action')
    save()
    return HttpResponse.json(payment)
  }),

  http.delete(`${base}/payments/:id`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const payment = db.payments.find((p) => p.id === params.id)
    if (!payment) return notFound()
    if (payment.status === 'approved') {
      db.dues = db.dues.filter((d) => !(payment.dueIds.includes(d.id) && d.advance))
      db.dues.filter((d) => payment.dueIds.includes(d.id) && d.status === 'paid').forEach((d) => (d.status = 'due'))
    }
    db.payments = db.payments.filter((p) => p.id !== payment.id)
    save()
    return HttpResponse.json({ ok: true })
  }),

  http.patch(`${base}/payments/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const payment = db.payments.find((p) => p.id === params.id)
    if (!payment) return notFound()
    if (payment.status === 'reversed' || payment.status === 'rejected') return bad('A rejected or reversed payment cannot be changed')
    const body = (await request.json()) as Partial<Payment>
    const next = { ...payment, ...Object.fromEntries(Object.entries(body).filter(([k, v]) => v !== undefined && ['method', 'txnRef', 'paidAt', 'fund'].includes(k))) }
    Object.assign(payment, next)
    save()
    return HttpResponse.json(payment)
  }),

  http.post(`${base}/dues/advance`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as { memberId: string; months: number; method?: Payment['method']; txnRef?: string }
    if (db.dues.some((d) => d.memberId === body.memberId && d.status === 'due')) return bad('This member still owes earlier months. Collect those first.')
    const mine = db.dues.filter((d) => d.memberId === body.memberId).sort((a, b) => b.year - a.year || b.month - a.month)
    let y = mine[0]?.year ?? new Date().getFullYear()
    let m = mine[0]?.month ?? new Date().getMonth() + 1
    const created = Array.from({ length: body.months }, () => {
      if (m === 12) { y += 1; m = 1 } else m += 1
      return { id: newId('d'), memberId: body.memberId, year: y, month: m, amount: db.community.monthlyDue, status: 'paid' as const, advance: true }
    })
    db.dues.push(...created)
    const payment: Payment = {
      id: newId('p'), memberId: body.memberId, dueIds: created.map((d) => d.id), amount: created.reduce((s, d) => s + d.amount, 0),
      method: body.method ?? 'cash', txnRef: body.txnRef ?? '', status: 'approved', fund: db.community.duesFund ?? 'general',
      paidAt: new Date().toISOString().slice(0, 10), recordedBy: 'কোষাধ্যক্ষ',
    }
    db.payments.push(payment)
    save()
    return HttpResponse.json(payment, { status: 201 })
  }),

  http.post(`${base}/dues/:id/edit`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const due = db.dues.find((d) => d.id === params.id)
    if (!due) return notFound()
    const body = (await request.json()) as { action: 'waive' | 'unwaive' | 'amount'; amount?: number; reason?: string }
    if (due.status === 'paid') return bad('This month is paid. Reverse the payment first if it was wrong.')
    if (body.action !== 'unwaive' && (body.reason ?? '').trim().length < 3) return bad('Write why (at least a few words)', { reason: 'required' })
    if (body.action === 'waive') Object.assign(due, { status: 'waived', note: body.reason })
    else if (body.action === 'unwaive') Object.assign(due, { status: 'due', note: '' })
    else Object.assign(due, { amount: body.amount ?? due.amount, note: body.reason })
    save()
    return HttpResponse.json(due)
  }),

  http.get(`${base}/expenses`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json([...db.expenses].sort((a, b) => b.date.localeCompare(a.date)))
  }),

  http.patch(`${base}/expenses/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const e = db.expenses.find((x) => x.id === params.id)
    if (!e) return notFound()
    Object.assign(e, (await request.json()) as Partial<typeof e>)
    save()
    return HttpResponse.json(e)
  }),

  http.post(`${base}/expenses`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Expense>
    const fields: Record<string, string> = {}
    if (!body.title?.trim()) fields.title = 'required'
    if (!body.amount || body.amount <= 0) fields.amount = 'required'
    if (!body.date) fields.date = 'required'
    if (Object.keys(fields).length) return bad('Please fill the required fields', fields)
    const expense: Expense = {
      id: newId('e'),
      title: body.title!.trim(),
      date: body.date!,
      description: body.description ?? '',
      amount: body.amount!,
      category: body.category ?? 'Other',
      fund: body.fund ?? 'general',
      receiptName: body.receiptName,
      createdBy: body.createdBy ?? 'Treasurer',
    }
    db.expenses.push(expense)
    save()
    return HttpResponse.json(expense, { status: 201 })
  }),

  // Demo only: remembers that a receipt was attached (the file itself is not kept).
  http.put(`${base}/expenses/:id/receipt`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const e = db.expenses.find((x) => x.id === params.id)
    if (!e) return notFound()
    e.receiptName = new URL(request.url).searchParams.get('name') ?? 'receipt'
    save()
    return HttpResponse.json({ ok: true, name: e.receiptName })
  }),

  http.get(`${base}/donations`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json([...db.donations].sort((a, b) => b.date.localeCompare(a.date)))
  }),

  http.post(`${base}/donations`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Donation>
    if (!body.amount || body.amount <= 0) return bad('Amount is required', { amount: 'required' })
    const member = db.members.find((m) => m.id === body.memberId)
    const donation: Donation = {
      id: newId('dn'),
      donorName: body.anonymous ? 'নাম প্রকাশে অনিচ্ছুক' : member?.name ?? (body.donorName?.trim() || 'নাম প্রকাশে অনিচ্ছুক'),
      memberId: member?.id,
      phone: body.phone,
      note: body.note,
      txnRef: body.txnRef,
      amount: body.amount,
      campaignId: body.campaignId || undefined,
      fund: body.fund ?? 'general',
      method: body.method ?? 'mobile',
      date: body.date ?? new Date().toISOString().slice(0, 10),
      anonymous: !!body.anonymous,
      // Like the server: a visitor's own report waits for a check; staff entries count at once.
      status: localStorage.getItem('communityhub-session') ? 'approved' : 'submitted',
    }
    db.donations.push(donation)
    const campaign = db.campaigns.find((c) => c.id === body.campaignId)
    if (campaign && donation.status === 'approved') campaign.raised += donation.amount
    save()
    return HttpResponse.json(donation, { status: 201 })
  }),

  http.post(`${base}/donations/:id/:action`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const d = db.donations.find((x) => x.id === params.id)
    if (!d) return notFound()
    if (params.action === 'reverse') {
      const reason = (((await request.json().catch(() => ({}))) as { reason?: string }).reason ?? '').trim()
      if (d.status && d.status !== 'approved') return bad('Only a confirmed gift can be reversed')
      if (reason.length < 3) return bad('Write why (at least a few words)', { reason: 'required' })
      d.status = 'reversed'
      d.reverseReason = reason
      const campaign = db.campaigns.find((c) => c.id === d.campaignId)
      if (campaign) campaign.raised -= d.amount
      save()
      return HttpResponse.json(d)
    }
    if (d.status !== 'submitted') return bad('This gift is not waiting for a check')
    d.status = params.action === 'approve' ? 'approved' : 'rejected'
    const camp = db.campaigns.find((c) => c.id === d.campaignId)
    if (camp && d.status === 'approved') camp.raised += d.amount
    save()
    return HttpResponse.json(d)
  }),

  http.delete(`${base}/donations/:id`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const i = db.donations.findIndex((d) => d.id === params.id)
    if (i < 0) return notFound()
    db.donations.splice(i, 1)
    save()
    return HttpResponse.json({ ok: true })
  }),

  http.patch(`${base}/donations/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const d = db.donations.find((x) => x.id === params.id)
    if (!d) return notFound()
    if (d.status === 'reversed' || d.status === 'rejected') return bad('A rejected or reversed gift cannot be changed')
    const body = (await request.json()) as Partial<Donation> & { reason?: string }
    const { reason, ...rest } = body
    void reason
    const before = d.amount
    Object.assign(d, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)))
    if (body.anonymous) d.donorName = 'নাম প্রকাশে অনিচ্ছুক'
    const campaign = db.campaigns.find((c) => c.id === d.campaignId)
    if (campaign) campaign.raised += d.amount - before
    save()
    return HttpResponse.json(d)
  }),

  http.get(`${base}/pledges`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const order = { pending: 0, partial: 1, paid: 2, cancelled: 3 }
    return HttpResponse.json([...db.pledges].sort((a, b) => order[a.status] - order[b.status] || b.createdAt.localeCompare(a.createdAt)))
  }),

  /** Someone promises an amount. Nothing is counted as income until it is paid. */
  http.post(`${base}/pledges`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Pledge>
    const member = db.members.find((m) => m.id === body.memberId)
    if (!member && !body.donorName?.trim()) return bad('Name is required', { donorName: 'required' })
    if (!body.amount || body.amount <= 0) return bad('Amount is required', { amount: 'required' })
    const pledge: Pledge = {
      id: newId('pl'),
      donorName: member?.name ?? body.donorName!.trim(),
      memberId: member?.id,
      phone: body.phone,
      amount: body.amount,
      paid: 0,
      campaignId: body.campaignId || undefined,
      fund: body.fund ?? 'general',
      dueDate: body.dueDate || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
      status: 'pending',
      note: body.note,
    }
    db.pledges.push(pledge)
    save()
    return HttpResponse.json(pledge, { status: 201 })
  }),

  /** Money received against a promise, in full or in part. */
  http.post(`${base}/pledges/:id/pay`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const pledge = db.pledges.find((p) => p.id === params.id)
    if (!pledge) return notFound()
    if (pledge.status === 'paid' || pledge.status === 'cancelled') return bad('This promise is already closed')
    const body = (await request.json()) as Partial<Donation>
    const remaining = pledge.amount - pledge.paid
    const amount = body.amount ?? remaining
    if (amount <= 0) return bad('Amount is required', { amount: 'required' })
    if (amount > remaining) return bad('More than the amount still due', { amount: 'too_much' })
    const donation: Donation = {
      id: newId('dn'),
      donorName: pledge.donorName,
      memberId: pledge.memberId,
      amount,
      campaignId: pledge.campaignId,
      fund: pledge.fund,
      method: body.method ?? 'cash',
      txnRef: body.txnRef,
      date: body.date ?? new Date().toISOString().slice(0, 10),
      anonymous: false,
      pledgeId: pledge.id,
    }
    db.donations.push(donation)
    pledge.paid += amount
    pledge.status = pledge.paid >= pledge.amount ? 'paid' : 'partial'
    const campaign = db.campaigns.find((c) => c.id === pledge.campaignId)
    if (campaign) campaign.raised += amount
    save()
    return HttpResponse.json(pledge)
  }),

  http.post(`${base}/pledges/:id/cancel`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const pledge = db.pledges.find((p) => p.id === params.id)
    if (!pledge) return notFound()
    if (pledge.status === 'paid') return bad('A paid promise cannot be cancelled')
    pledge.status = 'cancelled'
    save()
    return HttpResponse.json(pledge)
  }),

  http.get(`${base}/notices`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json(
      [...db.notices].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date)),
    )
  }),

  http.post(`${base}/notices`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Notice>
    if (!body.title?.trim()) return bad('Title is required', { title: 'required' })
    const notice: Notice = {
      id: newId('n'),
      title: body.title.trim(),
      body: body.body ?? '',
      date: new Date().toISOString().slice(0, 10),
      pinned: !!body.pinned,
    }
    db.notices.push(notice)
    save()
    return HttpResponse.json(notice, { status: 201 })
  }),

  http.patch(`${base}/notices/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const n = db.notices.find((x) => x.id === params.id)
    if (!n) return notFound()
    const body = (await request.json()) as Partial<Notice>
    if (body.title !== undefined && !body.title.trim()) return bad('Title is required', { title: 'required' })
    Object.assign(n, Object.fromEntries(Object.entries(body).filter(([k, v]) => v !== undefined && ['title', 'body', 'pinned'].includes(k))))
    save()
    return HttpResponse.json(n)
  }),

  http.delete(`${base}/notices/:id`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    db.notices = db.notices.filter((x) => x.id !== params.id)
    save()
    return HttpResponse.json({ ok: true })
  }),

  http.get(`${base}/activity/integrity`, async () => HttpResponse.json({ ok: true, checked: 4 })),

  http.post(`${base}/activity/clear`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    activityCleared = true
    return HttpResponse.json({ ok: true, removed: 4 })
  }),

  http.post(`${base}/activity/:id/undo`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    if (undoneActivity.has(String(params.id))) return bad('This change was already undone.')
    undoneActivity.add(String(params.id))
    return HttpResponse.json({ ok: true })
  }),

  http.get(`${base}/activity`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    if (activityCleared) {
      const items = [{ id: 'a0', at: new Date().toISOString(), action: 'data.activity_cleared', group: 'data', actor: { name: 'Shameem', role: 'owner' }, changes: [], meta: { removed: 4 } }]
      return HttpResponse.json({ items, page: 1, limit: 30, total: 1 })
    }
    const group = new URL(request.url).searchParams.get('group')
    const now = Date.now()
    const items = [
      { id: 'a1', at: new Date(now - 3600_000).toISOString(), action: 'payment.reversed', group: 'money', actor: { name: 'আব্দুল মোতালিব', role: 'treasurer' }, entity: { type: 'payment', label: 'রহিমা বেগম (GCF-002)' }, changes: [{ field: 'status', before: 'approved', after: 'reversed' }], reason: 'ভুল সদস্যের নামে লেখা হয়েছিল', meta: { months: ['2026-11'] } },
      { id: 'a2', at: new Date(now - 7200_000).toISOString(), action: 'payment.updated', group: 'money', actor: { name: 'আব্দুল মোতালিব', role: 'treasurer' }, entity: { type: 'payment', label: 'জাহাঙ্গীর আলম (GCF-006)' }, changes: [{ field: 'paidAt', before: '2026-12-01', after: '2026-12-02' }, { field: 'method', before: 'cash', after: 'mobile' }] },
      { id: 'a3', at: new Date(now - 86_400_000).toISOString(), action: 'expense.created', group: 'money', actor: { name: 'Shameem', role: 'owner' }, entity: { type: 'expense', label: '৬০ পরিবারের জন্য শীতের কম্বল' }, changes: [{ field: 'amount', after: 2600000 }, { field: 'date', after: '2026-12-02' }] },
      { id: 'a4', at: new Date(now - 2 * 86_400_000).toISOString(), action: 'notice.updated', group: 'content', actor: { name: 'Shameem', role: 'owner' }, entity: { type: 'notice', label: 'মাসিক সভা' }, changes: [{ field: 'title', before: 'সভা', after: 'মাসিক সভা' }] },
    ]
      .filter((x) => !group || x.group === group)
      .map((x) => ({ ...x, undo: undoneActivity.has(x.id) ? 'done' : 'available' }))
    return HttpResponse.json({ items, page: 1, limit: 30, total: items.length })
  }),

  http.get(`${base}/campaigns`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json(db.campaigns)
  }),

  http.get(`${base}/funds`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json(fundBalances())
  }),

  http.get(`${base}/reports/summary`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const year = Number(new URL(request.url).searchParams.get('year')) || undefined
    return HttpResponse.json(summary(year))
  }),

  http.post('/api/v1/communities', async ({ request }) => {
    await wait()
    const body = (await request.json()) as Partial<Community> & { slug?: string; owner?: { name?: string; password?: string } }
    if (!body.name?.en?.trim()) return bad('Community name is required', { name: 'required' })
    if (!body.owner?.name?.trim()) return bad('Enter your name', { name: 'required' })
    if ((body.owner.password ?? '').length < 10) return bad('Use at least 10 characters', { password: 'weak' })
    // Prototype: the new community reuses the sample members and money so there is something to look at.
    const { slug: _slug, owner, ...rest } = body
    db.community = { ...db.community, ...rest, slug: db.community.slug, status: 'pending' }
    save()
    return HttpResponse.json(
      { community: { slug: db.community.slug, status: 'pending' }, session: { name: owner.name, role: 'owner', community: db.community.slug } },
      { status: 201 },
    )
  }),

  http.get('/api/v1/config', () => HttpResponse.json({ emailReset: true })),

  http.get('/api/v1/communities-check/:slug', async ({ params }) => {
    const slug = String(params.slug)
    const ok = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug) && slug !== db.community.slug && !['admin', 'api', 'start'].includes(slug)
    return HttpResponse.json({ slug, available: ok, reason: ok ? undefined : 'This web address is taken' })
  }),

  http.get('/api/v1/communities', async () => {
    await wait()
    const c = db.community
    return HttpResponse.json(c.status === 'pending' || c.listed === false ? [] : [{ slug: c.slug, name: c.name, tagline: c.tagline, logoText: c.logoText, logoUrl: c.logoUrl, brand: c.brand }])
  }),

  http.get('/api/v1/platform/communities', async () => {
    await wait()
    const c = db.community
    return HttpResponse.json([{ id: 'c1', slug: c.slug, name: c.name, status: c.status ?? 'active', listed: c.listed !== false, domains: [], createdAt: new Date().toISOString(), members: db.members.length, owners: [{ name: 'Owner' }] }])
  }),

  http.patch('/api/v1/platform/communities/:id', async ({ request }) => {
    await wait()
    const body = (await request.json()) as { status?: 'active' | 'pending' }
    if (body.status === 'active' || body.status === 'pending') db.community = { ...db.community, status: body.status }
    save()
    return HttpResponse.json({ id: 'c1', slug: db.community.slug, status: db.community.status, domains: [] })
  }),

  // ---- Funds (খাত): communities name their own ----
  http.post(`${base}/funds`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const { name } = (await request.json()) as { name?: string }
    if (!name?.trim()) return bad('Name is required', { name: 'required' })
    if (db.funds.some((f) => f.name.trim() === name.trim())) return bad('A fund with this name already exists', { name: 'taken' })
    const fund = { id: newId('f'), name: name.trim(), balance: 0 }
    db.funds.push(fund)
    save()
    return HttpResponse.json(fund, { status: 201 })
  }),

  http.patch(`${base}/funds/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const fund = db.funds.find((f) => f.id === params.id)
    if (!fund) return notFound()
    const { name } = (await request.json()) as { name?: string }
    if (!name?.trim()) return bad('Name is required', { name: 'required' })
    fund.name = name.trim()
    save()
    return HttpResponse.json(fund)
  }),

  http.delete(`${base}/funds/:id`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const id = params.id as string
    if (id === 'general') return bad('The general fund cannot be removed')
    const used =
      db.payments.some((p) => p.fund === id) || db.donations.some((d) => d.fund === id) || db.expenses.some((e) => e.fund === id) ||
      db.pledges.some((p) => p.fund === id) || db.campaigns.some((c) => c.fund === id)
    if (used) return bad('This fund already has money records or appeals. Rename it instead.')
    db.funds = db.funds.filter((f) => f.id !== id)
    save()
    return HttpResponse.json({ ok: true })
  }),

  // ---- Appeals (সহায়তা আহ্বান) ----
  http.post(`${base}/campaigns`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Campaign>
    if (!body.title?.trim()) return bad('Title is required', { title: 'required' })
    if (!body.goal || body.goal <= 0) return bad('Set a goal amount', { goal: 'required' })
    if (!body.endsAt) return bad('Set an end date', { endsAt: 'required' })
    const c: Campaign = { id: newId('c'), title: body.title.trim(), description: body.description?.trim() ?? '', goal: body.goal, raised: 0, endsAt: body.endsAt, fund: body.fund ?? 'general' }
    db.campaigns.unshift(c)
    save()
    return HttpResponse.json(c, { status: 201 })
  }),

  http.patch(`${base}/campaigns/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const c = db.campaigns.find((x) => x.id === params.id)
    if (!c) return notFound()
    const body = (await request.json()) as Partial<Campaign>
    if (body.title !== undefined && !body.title.trim()) return bad('Title is required', { title: 'required' })
    if (body.goal !== undefined && body.goal <= 0) return bad('Set a goal amount', { goal: 'required' })
    // Money already raised stays with the fund it went to, so the fund can't change after the first gift.
    if (body.fund && body.fund !== c.fund && c.raised > 0) return bad('This appeal already has money. Its fund cannot change.')
    const { title, description, goal, endsAt, fund, closed } = body
    Object.assign(c, Object.fromEntries(Object.entries({ title, description, goal, endsAt, fund, closed }).filter(([, v]) => v !== undefined)))
    save()
    return HttpResponse.json(c)
  }),

  // ---- Team: who can log in and manage this community ----
  http.get(`${base}/team`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json(db.team)
  }),

  http.post(`${base}/team`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<TeamMember>
    if (!body.name?.trim()) return bad('Name is required', { name: 'required' })
    const phone = digits(body.phone)
    if (phone.length !== 11 || !phone.startsWith('01')) return bad('Enter an 11-digit mobile number', { phone: 'invalid' })
    if (db.team.some((x) => digits(x.phone) === phone)) return bad('This number is already on the team', { phone: 'taken' })
    if (body.role !== 'admin' && body.role !== 'treasurer') return bad('Choose admin or treasurer')
    const person: TeamMember = {
      id: newId('t'),
      name: body.name.trim(),
      phone: body.phone!.trim(),
      email: body.email?.trim() || undefined,
      role: body.role,
      status: 'invited',
      invitedAt: new Date().toISOString().slice(0, 10),
      inviteToken: newId('inv'),
    }
    db.team.push(person)
    save()
    return HttpResponse.json(person, { status: 201 })
  }),

  http.patch(`${base}/team/:id`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const person = db.team.find((x) => x.id === params.id)
    if (!person) return notFound()
    const body = (await request.json()) as { role?: TeamMember['role'] }
    if (person.role === 'owner') return bad('The owner’s role cannot be changed here')
    if (body.role !== 'admin' && body.role !== 'treasurer') return bad('Choose admin or treasurer')
    person.role = body.role
    save()
    return HttpResponse.json(person)
  }),

  http.post(`${base}/team/:id/resend`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const person = db.team.find((x) => x.id === params.id)
    if (!person || person.status !== 'invited') return notFound()
    person.inviteToken = newId('inv')
    person.invitedAt = new Date().toISOString().slice(0, 10)
    save()
    return HttpResponse.json(person)
  }),

  http.post(`${base}/team/:id/reset-link`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const person = db.team.find((x) => x.id === params.id)
    if (!person || person.status !== 'active') return notFound()
    person.inviteToken = newId('rst')
    save()
    return HttpResponse.json(person)
  }),

  http.delete(`${base}/team/:id`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const person = db.team.find((x) => x.id === params.id)
    if (!person) return notFound()
    if (person.role === 'owner') return bad('The owner cannot be removed')
    db.team = db.team.filter((x) => x.id !== person.id)
    delete db.passwords[person.id]
    save()
    return HttpResponse.json({ ok: true })
  }),

  // ---- Invite link: the new person sets their own password ----
  http.get(`${base}/invites/:token`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const person = db.team.find((x) => x.inviteToken && x.inviteToken === params.token)
    if (!person) return HttpResponse.json({ error: { code: 'not_found', message: 'This invite link has expired or was already used' } }, { status: 404 })
    return HttpResponse.json({ name: person.name, role: person.role, phone: person.phone, reset: person.status === 'active' })
  }),

  http.post(`${base}/invites/:token`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const person = db.team.find((x) => x.inviteToken && x.inviteToken === params.token)
    if (!person) return HttpResponse.json({ error: { code: 'not_found', message: 'This invite link has expired or was already used' } }, { status: 404 })
    const { password } = (await request.json()) as { password?: string }
    if (!password || password.length < 8) return bad('Use at least 8 characters', { password: 'short' })
    db.passwords[person.id] = password
    person.status = 'active'
    person.inviteToken = undefined
    person.lastLoginAt = new Date().toISOString().slice(0, 10)
    save()
    return HttpResponse.json({ name: person.name, role: person.role })
  }),

  http.post(`${base}/auth/login`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const { phone, password } = (await request.json()) as { phone?: string; password?: string }
    const id = (phone ?? '').trim().toLowerCase()
    const person = db.team.find((x) => (id.includes('@') ? x.email?.toLowerCase() === id : digits(x.phone) === digits(phone)) && x.status === 'active')
    if (person && db.passwords[person.id] === password) {
      person.lastLoginAt = new Date().toISOString().slice(0, 10)
      save()
      return HttpResponse.json({ name: person.name, role: person.role, memberId: person.memberId })
    }
    // Prototype: members use the shared demo password. The real app will log members in with an SMS code.
    const member = db.members.find((m) => digits(m.phone) === digits(phone) && m.status === 'active')
    if (!person && member && password === 'demo-password') return HttpResponse.json({ name: member.name, role: 'member', memberId: member.id })
    return HttpResponse.json({ error: { code: 'unauthorized', message: 'Wrong phone number or password' } }, { status: 401 })
  }),

  // ---- Forgot password: a free 6-digit code by email (SMS is an optional paid add-on later) ----
  http.post(`${base}/auth/forgot`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const { email } = (await request.json()) as { email?: string }
    const key = (email ?? '').trim().toLowerCase()
    const person = db.team.find((x) => x.email?.toLowerCase() === key && x.status === 'active')
    // Same answer either way, so nobody can find out who is on the team.
    if (person) db.resetCodes[key] = DEMO_CODE
    save()
    return HttpResponse.json({ ok: true })
  }),

  http.post(`${base}/auth/reset`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const { email, code, password } = (await request.json()) as { email?: string; code?: string; password?: string }
    const key = (email ?? '').trim().toLowerCase()
    if (!db.resetCodes[key] || db.resetCodes[key] !== code?.trim()) return bad('That code is not right', { code: 'invalid' })
    if (!password || password.length < 8) return bad('Use at least 8 characters', { password: 'short' })
    const person = db.team.find((x) => x.email?.toLowerCase() === key)!
    db.passwords[person.id] = password
    delete db.resetCodes[key]
    save()
    return HttpResponse.json({ name: person.name, role: person.role })
  }),

  // Prototype stand-in for "Log in with Google". The real app verifies a Google ID token
  // and matches the Google email to a member or team account.
  http.post(`${base}/auth/google`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const member = db.members.find((m) => m.id === 'm6')!
    return HttpResponse.json({ name: member.name, role: 'member', memberId: member.id })
  }),

  http.post('/api/v1/demo/reset', async () => {
    resetDb()
    resetBlood()
    return HttpResponse.json({ ok: true })
  }),
  ...bloodHandlers,
]
