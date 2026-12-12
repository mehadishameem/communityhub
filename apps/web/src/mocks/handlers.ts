import { http, HttpResponse, delay } from 'msw'
import type { Community, Expense, Member, Notice, Payment, Donation, Pledge } from '../api/types'
import { db, fundBalances, newId, resetDb, save, summary } from './db'

const base = '/api/v1/communities/:slug'

const notFound = () => HttpResponse.json({ error: { code: 'not_found', message: 'Community not found' } }, { status: 404 })
const bad = (message: string, fields?: Record<string, string>) =>
  HttpResponse.json({ error: { code: 'validation', message, fields } }, { status: 400 })

const guard = (slug: unknown) => slug === db.community.slug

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

  http.get(`${base}/dues`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const url = new URL(request.url)
    const year = Number(url.searchParams.get('year') ?? 0)
    const month = Number(url.searchParams.get('month') ?? 0)
    const memberId = url.searchParams.get('memberId')
    return HttpResponse.json(
      db.dues.filter(
        (d) => (!year || d.year === year) && (!month || d.month === month) && (!memberId || d.memberId === memberId),
      ),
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
    if ((body.method === 'bkash' || body.method === 'nagad') && !body.txnRef?.trim())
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

  http.post(`${base}/payments/:id/:action`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const payment = db.payments.find((p) => p.id === params.id)
    if (!payment) return notFound()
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

  http.get(`${base}/expenses`, async ({ params }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    return HttpResponse.json([...db.expenses].sort((a, b) => b.date.localeCompare(a.date)))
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
      method: body.method ?? 'bkash',
      date: body.date ?? new Date().toISOString().slice(0, 10),
      anonymous: !!body.anonymous,
    }
    db.donations.push(donation)
    const campaign = db.campaigns.find((c) => c.id === body.campaignId)
    if (campaign) campaign.raised += donation.amount
    save()
    return HttpResponse.json(donation, { status: 201 })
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
    const body = (await request.json()) as Partial<Community>
    if (!body.name?.en?.trim()) return bad('Community name is required', { name: 'required' })
    // Prototype: the new community reuses the sample members and money so there is something to look at.
    db.community = { ...db.community, ...body, slug: db.community.slug }
    save()
    return HttpResponse.json(db.community, { status: 201 })
  }),

  http.post('/api/v1/demo/reset', async () => {
    resetDb()
    return HttpResponse.json({ ok: true })
  }),
]
