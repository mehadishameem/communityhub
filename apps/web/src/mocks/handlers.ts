import { http, HttpResponse, delay } from 'msw'
import type { Community, Expense, Member, Notice, Payment, Donation } from '../api/types'
import { db, fundBalances, newId, resetDb, save, summary } from './db'

const base = '/api/v1/communities/:slug'

const notFound = () => HttpResponse.json({ error: { code: 'not_found', message: 'Community not found' } }, { status: 404 })
const bad = (message: string, fields?: Record<string, string>) =>
  HttpResponse.json({ error: { code: 'validation', message, fields } }, { status: 400 })

const guard = (slug: unknown) => slug === db.community.slug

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

  http.post(`${base}/members`, async ({ params, request }) => {
    await wait()
    if (!guard(params.slug)) return notFound()
    const body = (await request.json()) as Partial<Member>
    if (!body.name?.trim()) return bad('Name is required', { name: 'required' })
    const member: Member = {
      id: newId('m'),
      memberNo: `${db.community.logoText}-${String(db.members.length + 1).padStart(3, '0')}`,
      name: body.name.trim(),
      phone: body.phone ?? '',
      village: body.village ?? '',
      bloodGroup: body.bloodGroup ?? '',
      category: body.category ?? 'general',
      joinedAt: new Date().toISOString().slice(0, 10),
      status: 'active',
    }
    db.members.push(member)
    save()
    return HttpResponse.json(member, { status: 201 })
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
    const body = (await request.json()) as Partial<Donation> & { txnRef?: string }
    if (!body.amount || body.amount <= 0) return bad('Amount is required', { amount: 'required' })
    const donation: Donation = {
      id: newId('dn'),
      donorName: body.anonymous ? 'Anonymous' : body.donorName?.trim() || 'Anonymous',
      amount: body.amount,
      campaignId: body.campaignId,
      fund: body.fund ?? 'general',
      method: body.method ?? 'bkash',
      date: new Date().toISOString().slice(0, 10),
      anonymous: !!body.anonymous,
    }
    db.donations.push(donation)
    const campaign = db.campaigns.find((c) => c.id === body.campaignId)
    if (campaign) campaign.raised += donation.amount
    save()
    return HttpResponse.json(donation, { status: 201 })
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
