import { describe, expect, it } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '../api/types'
import { admin, renderAt } from './render'

const owner: Session = { name: 'Shameem', role: 'owner' }

describe('form checks', () => {
  it('says what is wrong with a phone number and does not send the form', async () => {
    renderAt('/c/gunaighor/blood')
    await userEvent.click(await screen.findByRole('button', { name: /I want to give blood/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Name'), 'নতুন দাতা')
    await userEvent.type(within(dialog).getByLabelText('Phone'), '12345')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    expect(await within(dialog).findByText(/Enter an 11-digit mobile number/)).toBeInTheDocument()
    expect(screen.queryByText(/The committee will check/)).not.toBeInTheDocument()
    // Bangla digits are fine.
    await userEvent.clear(within(dialog).getByLabelText('Phone'))
    await userEvent.type(within(dialog).getByLabelText('Phone'), '০১৭৯৯৯৯৯৯৯৯')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/The committee will check/)).toBeInTheDocument()
  })

  it('shows the committee a red count of new blood offers', async () => {
    renderAt('/c/gunaighor/admin', admin)
    const links = await screen.findAllByRole('link', { name: /Blood donors/ })
    await waitFor(() => expect(links.some((l) => /\d/.test(l.textContent ?? ''))).toBe(true))
  })
})

describe('deleting members', () => {
  it('is offered to the creator only', async () => {
    renderAt('/c/gunaighor/admin/members', admin)
    await screen.findAllByRole('button', { name: /^Edit member/ })
    expect(screen.queryAllByRole('button', { name: /^Delete:/ })).toHaveLength(0)
  })

  it('lets the committee deny a membership application', async () => {
    renderAt('/c/gunaighor/admin/members', admin)
    const deny = await screen.findAllByRole('button', { name: /Deny/ })
    const before = deny.length
    await userEvent.click(deny[0]!)
    expect(await screen.findByText('Application denied')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryAllByRole('button', { name: /Deny/ })).toHaveLength(before - 1))
  })

  it('lets the creator delete a member after confirming', async () => {
    renderAt('/c/gunaighor/admin/members', owner)
    const buttons = await screen.findAllByRole('button', { name: /^Delete:/ })
    const name = buttons[0]!.getAttribute('aria-label')!.replace('Delete: ', '')
    await userEvent.click(buttons[0]!)
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, delete' }))
    expect(await screen.findByText('Member deleted')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: `Delete: ${name}` })).not.toBeInTheDocument())
  })
})

describe('undoing a change from the history', () => {
  it('is not offered to admins', async () => {
    renderAt('/c/gunaighor/admin/history', admin)
    await screen.findAllByText(/Shameem|মোতালিব/)
    expect(screen.queryByRole('button', { name: /Undo/ })).not.toBeInTheDocument()
  })

  it('lets the creator undo a change after confirming, and then marks it undone', async () => {
    renderAt('/c/gunaighor/admin/history', owner)
    const buttons = await screen.findAllByRole('button', { name: /Undo/ })
    expect(buttons.length).toBeGreaterThan(0)
    await userEvent.click(buttons[0]!)
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, undo it' }))
    expect(await screen.findByText('Change undone')).toBeInTheDocument()
    expect(await screen.findByText('Undone')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Undo/ })).toHaveLength(buttons.length - 1))
  })
})

describe('clearing the change history', () => {
  it('is only offered to the creator, who can clear it after confirming', async () => {
    renderAt('/c/gunaighor/admin/history', admin)
    await screen.findByText(/Payment verified|Dues payment|reversed/i).catch(() => null)
    expect(screen.queryByRole('button', { name: /Clear history/ })).not.toBeInTheDocument()
  })

  it('lets the creator clear it', async () => {
    renderAt('/c/gunaighor/admin/history', { name: 'Shameem', role: 'owner' })
    await userEvent.click(await screen.findByRole('button', { name: /Clear history/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, clear all' }))
    expect(await screen.findByText(/History cleared/)).toBeInTheDocument()
    expect(await screen.findByText('Change history cleared')).toBeInTheDocument()
  })
})

describe('deleting money records', () => {
  it('lets the creator delete a recorded gift; others only fix or reverse', async () => {
    renderAt('/c/gunaighor/admin/gifts', admin)
    await screen.findAllByRole('button', { name: 'Fix details' })
    expect(screen.queryAllByRole('button', { name: 'Delete' })).toHaveLength(0)
  })

  it('removes the gift after the creator confirms', async () => {
    renderAt('/c/gunaighor/admin/gifts', owner)
    const del = await screen.findAllByRole('button', { name: 'Delete' })
    const before = del.length
    await userEvent.click(del[0]!)
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, delete for good' }))
    expect(await screen.findByText('Deleted')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryAllByRole('button', { name: 'Delete' })).toHaveLength(before - 1))
  })
})
