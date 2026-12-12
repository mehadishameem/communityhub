import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { admin, member, renderAt, treasurer } from './render'
import { db } from '../mocks/db'

describe('public site', () => {
  it('shows the community name, fund summary and campaigns', async () => {
    renderAt('/c/gunaighor')
    expect(await screen.findByRole('heading', { level: 1, name: /the neighbourhood answers first/ })).toBeInTheDocument()
    expect(screen.getAllByText('Gunaighor Community Foundation').length).toBeGreaterThan(0)
    expect(await screen.findAllByText('Collected')).not.toHaveLength(0)
    expect(await screen.findByText('১০০ পরিবারের জন্য শীতের কম্বল')).toBeInTheDocument()
    expect(screen.getByText('Two ways to stand with us')).toBeInTheDocument()
  })

  it('switches to Bangla', async () => {
    renderAt('/c/gunaighor')
    await screen.findByRole('heading', { level: 1 })
    await userEvent.click(screen.getAllByRole('button', { name: 'Switch language' })[0])
    expect(await screen.findByRole('heading', { level: 1, name: 'প্রতিবেশীর বিপদে প্রথম সাড়া দেয় প্রতিবেশীরাই।' })).toBeInTheDocument()
    expect(screen.getByText('পাশে থাকার দুটি উপায়')).toBeInTheDocument()
  })

  it('lists who paid and who owes for a month, owing first', async () => {
    renderAt('/c/gunaighor/contributions')
    expect(await screen.findByText(/of 17 permanent members have paid/)).toBeInTheDocument()
    const badges = await screen.findAllByText(/^(Paid|Due)$/)
    expect(badges[0]).toHaveTextContent('Due')
  })

  it('records a donation toward a campaign', async () => {
    renderAt('/c/gunaighor/donate?campaign=c2')
    const before = db.campaigns.find((c) => c.id === 'c2')!.raised
    await userEvent.type(await screen.findByLabelText('Amount (৳)'), '1500')
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/record your gift shortly/)).toBeInTheDocument()
    expect(db.campaigns.find((c) => c.id === 'c2')!.raised).toBe(before + 150000)
  })
})

describe('roles and modules', () => {
  it('sends signed-out visitors from the dashboard to sign in', async () => {
    const { router } = renderAt('/c/gunaighor/admin')
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/gunaighor/login'))
  })

  it('hides Settings from a treasurer but shows it to an admin', async () => {
    renderAt('/c/gunaighor/admin', treasurer)
    await screen.findByText('Hello, Motalib')
    expect(screen.queryByRole('link', { name: /Settings/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Verify payments/ }).length).toBeGreaterThan(0)
  })

  it('removes a module from menus when it is switched off', async () => {
    db.community.modules.expenses = false
    renderAt('/c/gunaighor/admin', admin)
    await screen.findByText('Hello, Shameem')
    expect(screen.queryByRole('link', { name: /^Expenses/ })).not.toBeInTheDocument()
  })
})

describe('dues and payments', () => {
  it('member reports a payment, treasurer approves it, and the month becomes paid', async () => {
    const first = renderAt('/c/gunaighor/me', member)
    expect(await screen.findByText('You owe')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'I have paid' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText(/Transaction ID/), 'TESTTX1')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/treasurer will verify/)).toBeInTheDocument()
    const submitted = db.payments.find((p) => p.txnRef === 'TESTTX1')!
    expect(submitted.status).toBe('submitted')
    first.unmount()

    renderAt('/c/gunaighor/admin/approvals', treasurer)
    const card = (await screen.findByText('TESTTX1')).closest('div.rounded-xl') as HTMLElement
    await userEvent.click(within(card).getByRole('button', { name: /Verify/ }))
    await waitFor(() => expect(db.payments.find((p) => p.id === submitted.id)!.status).toBe('approved'))
    submitted.dueIds.forEach((id) => expect(db.dues.find((d) => d.id === id)!.status).toBe('paid'))
  })

  it('requires a transaction ID for bKash payments', async () => {
    renderAt('/c/gunaighor/me', member)
    await userEvent.click(await screen.findByRole('button', { name: 'I have paid' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Transaction ID is required')
  })

  it('admin adds a new member', async () => {
    renderAt('/c/gunaighor/admin/members?new=1', admin)
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Test Person')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add member' }))
    expect(await screen.findByText('Test Person')).toBeInTheDocument()
    expect(db.members).toHaveLength(27)
    expect(db.members.at(-1)!.type).toBe('permanent')
  })
  it('records a one-time gift from a non-member', async () => {
    renderAt('/c/gunaighor/admin/gifts?new=1', treasurer)
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('tab', { name: 'From someone else' }))
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Well Wisher')
    await userEvent.type(within(dialog).getByLabelText('Amount (৳)'), '2000')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record a gift' }))
    expect(await screen.findByText('Well Wisher')).toBeInTheDocument()
    const gift = db.donations.find((d) => d.donorName === 'Well Wisher')!
    expect(gift.amount).toBe(200000)
    expect(gift.memberId).toBeUndefined()
  })

  it('accepts a membership application from the public site', async () => {
    const first = renderAt('/c/gunaighor/donate?tab=join')
    await userEvent.type(await screen.findByLabelText('Name'), 'New Applicant')
    await userEvent.type(screen.getByLabelText('Phone'), '01811111111')
    await userEvent.click(screen.getByRole('button', { name: 'Send application' }))
    expect(await screen.findByText(/application has been sent/)).toBeInTheDocument()
    expect(db.members.find((m) => m.name === 'New Applicant')!.status).toBe('pending')
    first.unmount()

    renderAt('/c/gunaighor/admin/members', admin)
    const row = (await screen.findByText('New Applicant')).closest('li') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: /Accept/ }))
    await waitFor(() => expect(db.members.find((m) => m.name === 'New Applicant')!.status).toBe('active'))
    expect(db.dues.some((d) => d.memberId === db.members.find((m) => m.name === 'New Applicant')!.id)).toBe(true)
  })

  it('shows supporters no monthly dues', async () => {
    renderAt('/c/gunaighor/me', { name: 'x', role: 'member', memberId: 'm4' })
    expect(await screen.findByText(/no monthly dues/)).toBeInTheDocument()
  })
})
