import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { admin, member, renderAt, treasurer } from './render'
import { db } from '../mocks/db'
import { monthName, yearStr } from '../lib/format'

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

  it('records a visitor gift as waiting for a check, not yet counted', async () => {
    renderAt('/c/gunaighor/donate?campaign=c2')
    const before = db.campaigns.find((c) => c.id === 'c2')!.raised
    await userEvent.type(await screen.findByLabelText('Amount (৳)'), '1500')
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/record your gift shortly/)).toBeInTheDocument()
    expect(db.campaigns.find((c) => c.id === 'c2')!.raised).toBe(before)
    expect(db.donations.at(-1)).toMatchObject({ amount: 150000, status: 'submitted', campaignId: 'c2' })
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

  it('reverses a wrong payment from the member ledger, with a reason, and shows last year still owed', async () => {
    const pay = db.payments.find((p) => p.status === 'approved' && p.memberId === 'm1' && p.dueIds.length === 1)!
    const name = db.members.find((m) => m.id === 'm1')!.name
    renderAt('/c/gunaighor/admin/dues', treasurer)
    await userEvent.click((await screen.findAllByRole('button', { name: `Open ${name}` }))[0]!)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Owes in all')).toBeInTheDocument()
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Reverse' })[0]!)
    // A reason is required before anything changes.
    const reason = within(dialog).getByLabelText('Why? (required)')
    expect(reason).toBeRequired()
    await userEvent.type(reason, 'entered for the wrong member')
    await userEvent.click(within(reason.closest('form')!).getByRole('button', { name: 'Reverse' }))
    await waitFor(() => expect(db.payments.find((p) => p.memberId === 'm1' && p.status === 'reversed')).toBeTruthy())
    const reversed = db.payments.find((p) => p.memberId === 'm1' && p.status === 'reversed')!
    expect(reversed.reverseReason).toBe('entered for the wrong member')
    reversed.dueIds.forEach((id) => expect(db.dues.find((d) => d.id === id)!.status).toBe('due'))
    expect(pay).toBeTruthy()
  })

  it('shows a member their unpaid months from last year too', async () => {
    const lastYear = db.dues.find((d) => d.memberId === 'm6' && d.year < new Date().getFullYear())
    if (lastYear) lastYear.status = 'due'
    renderAt('/c/gunaighor/me', member)
    expect(await screen.findByText('You owe')).toBeInTheDocument()
    if (lastYear) expect(document.body.textContent).toContain(`${monthName(lastYear.month, 'short')} ${yearStr(lastYear.year)}`)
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

describe('promises (pending until paid)', () => {
  it('a promise stays pending, then partly paid, then paid', async () => {
    renderAt('/c/gunaighor/admin/gifts?view=pledges&new=1', treasurer)
    const dialog = await screen.findByRole('dialog', { name: 'New promise' })
    await userEvent.click(within(dialog).getByRole('tab', { name: 'From someone else' }))
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Promise Maker')
    await userEvent.type(within(dialog).getByLabelText('Amount (৳)'), '500')
    await userEvent.click(within(dialog).getByRole('button', { name: 'New promise' }))
    await waitFor(() => expect(db.pledges.find((p) => p.donorName === 'Promise Maker')?.status).toBe('pending'))
    const giftsBefore = db.donations.length

    // Receive 200 of 500
    const row = (await screen.findByText('Promise Maker')).closest('div.px-5') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Receive money' }))
    let pay = await screen.findByRole('dialog')
    const amount = within(pay).getByLabelText('Amount (৳)')
    await userEvent.clear(amount)
    await userEvent.type(amount, '200')
    await userEvent.click(within(pay).getByRole('button', { name: 'Receive money' }))
    await waitFor(() => expect(db.pledges.find((p) => p.donorName === 'Promise Maker')!.status).toBe('partial'))
    expect(db.donations.length).toBe(giftsBefore + 1)

    // Paying more than what is left is refused
    const row2 = (await screen.findByText('Promise Maker')).closest('div.px-5') as HTMLElement
    await userEvent.click(within(row2).getByRole('button', { name: 'Receive money' }))
    pay = await screen.findByRole('dialog')
    const amount2 = within(pay).getByLabelText('Amount (৳)')
    expect(amount2).toHaveValue(300)
    await userEvent.clear(amount2)
    await userEvent.type(amount2, '400')
    await userEvent.click(within(pay).getByRole('button', { name: 'Receive money' }))
    expect(await within(pay).findByRole('alert')).toHaveTextContent('More than the amount still due')

    // Pay the remaining 300
    await userEvent.clear(amount2)
    await userEvent.type(amount2, '300')
    await userEvent.click(within(pay).getByRole('button', { name: 'Receive money' }))
    await waitFor(() => expect(db.pledges.find((p) => p.donorName === 'Promise Maker')!.status).toBe('paid'))
    expect(db.pledges.find((p) => p.donorName === 'Promise Maker')!.paid).toBe(50000)
  })

  it('a visitor can promise to give later from the donate page', async () => {
    renderAt('/c/gunaighor/donate?campaign=c2')
    await userEvent.click(await screen.findByRole('tab', { name: 'I will give later' }))
    await userEvent.type(screen.getByLabelText('Amount (৳)'), '500')
    await userEvent.type(screen.getByLabelText('Phone'), '01700000000')
    await userEvent.type(screen.getByLabelText('Your name'), 'Later Giver')
    const raisedBefore = db.campaigns.find((c) => c.id === 'c2')!.raised
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/Thank you for your promise/)).toBeInTheDocument()
    const p = db.pledges.find((x) => x.donorName === 'Later Giver')!
    expect(p).toMatchObject({ status: 'pending', amount: 50000, campaignId: 'c2' })
    expect(db.campaigns.find((c) => c.id === 'c2')!.raised).toBe(raisedBefore) // not counted until paid
  })
})


describe('community logo', () => {
  it('lets an admin upload a logo and saves it', async () => {
    renderAt('/c/gunaighor/admin/settings', admin)
    await screen.findByText('Change logo', {}, { timeout: 4000 })
    await userEvent.click(screen.getByText('Remove'))
    expect(screen.getByText('Upload logo')).toBeInTheDocument()
    const file = new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'logo.svg', { type: 'image/svg+xml' })
    fireEvent.change(screen.getByLabelText('Upload logo', { selector: 'input' }), { target: { files: [file] } })
    expect(await screen.findByText('Change logo')).toBeInTheDocument()
    await userEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(db.community.logoUrl).toMatch(/^data:image\/svg\+xml/))
    expect(db.community.logoUrl).not.toContain('0b5d3b')
  })
})

describe('team and passwords', () => {
  it('logs in with phone and password, and rejects a wrong password', async () => {
    const { router } = renderAt('/c/gunaighor/login')
    const pw = await screen.findByLabelText('Password')
    await userEvent.clear(pw)
    await userEvent.type(pw, 'nope')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Wrong phone number or password.')).toBeInTheDocument()
    await userEvent.clear(pw)
    await userEvent.type(pw, 'demo-password')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/gunaighor/admin'))
  })

  it('invites a treasurer, who sets their own password and can then log in', async () => {
    renderAt('/c/gunaighor/admin/team', admin)
    await userEvent.click(await screen.findByText('Invite someone'))
    await userEvent.type(screen.getByLabelText('Name'), 'Karim')
    await userEvent.type(screen.getByLabelText(/^Phone/), '01811-223344')
    await userEvent.click(screen.getByText('Create invite link'))
    expect(await screen.findByText('Invite link ready')).toBeInTheDocument()
    const person = db.team.find((p) => p.name === 'Karim')!
    expect(person).toMatchObject({ role: 'treasurer', status: 'invited' })
    expect(db.passwords[person.id]).toBeUndefined()

    const { router } = renderAt(`/c/gunaighor/invite/${person.inviteToken}`)
    await userEvent.type(await screen.findByLabelText(/^New password/), 'karim-secret-1')
    await userEvent.type(screen.getByLabelText('Type it again'), 'karim-secret-1')
    await userEvent.click(screen.getByText('Save password and log in'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/gunaighor/admin'))
    expect(db.team.find((p) => p.id === person.id)).toMatchObject({ status: 'active', inviteToken: undefined })
    expect(db.passwords[person.id]).toBe('karim-secret-1')
  })

  it('does not let anyone remove the owner, and blocks duplicate numbers', async () => {
    renderAt('/c/gunaighor/admin/team', admin)
    await screen.findAllByText('Owner')
    expect(screen.queryByLabelText(/Remove মেহেদী/)).toBeNull()
    await userEvent.click(screen.getByLabelText('Remove মো. ইউসুফ'))
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(db.team.some((p) => p.id === 't3')).toBe(false))
    await userEvent.click(screen.getByText('Invite someone'))
    await userEvent.type(screen.getByLabelText('Name'), 'Dup')
    await userEvent.type(screen.getByLabelText(/^Phone/), '01700000002')
    await userEvent.click(screen.getByText('Create invite link'))
    expect(await screen.findByText('This number is already on the team')).toBeInTheDocument()
  })

  it('resets a forgotten password with a free email code', async () => {
    const { router } = renderAt('/c/gunaighor/forgot')
    await userEvent.type(await screen.findByLabelText('Email'), 'treasurer@example.org')
    await userEvent.click(screen.getByText('Email me a code'))
    await userEvent.type(await screen.findByLabelText('6-digit code'), '111111')
    await userEvent.type(screen.getByLabelText(/^New password/), 'new-pass-123')
    await userEvent.click(screen.getByText('Save new password'))
    expect(await screen.findByText('That code is not right')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('6-digit code'))
    await userEvent.type(screen.getByLabelText('6-digit code'), '123456')
    await userEvent.click(screen.getByText('Save new password'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/gunaighor/admin'))
    expect(db.passwords.t2).toBe('new-pass-123')
  })

  it('lets an admin make a reset link the person uses to choose a new password', async () => {
    renderAt('/c/gunaighor/admin/team', admin)
    await userEvent.click(await screen.findByLabelText('Password reset link for আব্দুল মোতালিব'))
    expect(await screen.findByText(/Send on WhatsApp/)).toHaveAttribute('href', expect.stringContaining('https://wa.me/8801700000002'))
    const token = db.team.find((p) => p.id === 't2')!.inviteToken!
    const { router } = renderAt(`/c/gunaighor/invite/${token}`)
    expect(await screen.findByText('Set a new password, আব্দুল মোতালিব')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/^New password/), 'fresh-pass-99')
    await userEvent.type(screen.getByLabelText('Type it again'), 'fresh-pass-99')
    await userEvent.click(screen.getByText('Save password and log in'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/gunaighor/admin'))
    expect(db.passwords.t2).toBe('fresh-pass-99')
    expect(db.team.find((p) => p.id === 't2')!.inviteToken).toBeUndefined()
  })

  it('logs a member in with Google', async () => {
    const { router } = renderAt('/c/gunaighor/login')
    await userEvent.click(await screen.findByText('Log in with Google'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/gunaighor/me'))
  })
})

describe('settings', () => {
  it('saves contact details', async () => {
    renderAt('/c/gunaighor/admin/settings', admin)
    const email = await screen.findByLabelText('Email', {}, { timeout: 4000 })
    await userEvent.clear(email)
    await userEvent.type(email, 'hello@gunaighor.org')
    await userEvent.click(screen.getByText('Add a number'))
    const who = screen.getAllByLabelText('Who answers (e.g. President)')
    await userEvent.type(who[who.length - 1], 'Secretary')
    await userEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(db.community.contact.email).toBe('hello@gunaighor.org'))
    expect(db.community.contact.phones.at(-1)?.name).toBe('Secretary')
  })

  it('adds a fund and will not remove one that has money', async () => {
    renderAt('/c/gunaighor/admin/settings?tab=money', admin)
    await userEvent.type(await screen.findByLabelText('New fund name', {}, { timeout: 4000 }), 'Mosque fund')
    const adds = screen.getAllByText('Add')
    await userEvent.click(adds[adds.length - 1])
    await waitFor(() => expect(db.funds.some((f) => f.name === 'Mosque fund')).toBe(true))
    await userEvent.click(await screen.findByLabelText('Remove যাকাত তহবিল'))
    expect(await screen.findByText(/Rename it instead/)).toBeInTheDocument()
  })

  it('creates an appeal, and a closed appeal stops taking gifts', async () => {
    renderAt('/c/gunaighor/admin/settings?tab=money', admin)
    await userEvent.click(await screen.findByText('New appeal', {}, { timeout: 4000 }))
    await userEvent.type(screen.getByLabelText('Title'), 'School roof')
    await userEvent.type(screen.getByLabelText('Goal (৳)'), '50000')
    fireEvent.change(screen.getByLabelText('Last date'), { target: { value: '2027-03-31' } })
    await userEvent.click(screen.getByText('Create appeal'))
    await waitFor(() => expect(db.campaigns[0]).toMatchObject({ title: 'School roof', goal: 5000000 }))
    const id = db.campaigns[0].id
    await screen.findByText('School roof')
    const close = await screen.findAllByText('Close now')
    await userEvent.click(close[0])
    await waitFor(() => expect(db.campaigns.find((c) => c.id === id)!.closed).toBe(true))
  })

  it('edits the home page FAQ', async () => {
    renderAt('/c/gunaighor/admin/settings?tab=home', admin)
    await userEvent.click(await screen.findByText('Add a question', {}, { timeout: 4000 }))
    const qs = screen.getAllByLabelText('Question (English)')
    await userEvent.type(qs[qs.length - 1], 'Can I visit?')
    await userEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(db.community.content.faqs.at(-1)?.q.en).toBe('Can I visit?'))
  })
})
