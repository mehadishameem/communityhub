import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { admin, member, renderAt } from './render'

describe('blood donor list', () => {
  it('shows visitors who can give, without phone numbers, and takes an offer', async () => {
    renderAt('/c/gunaighor/blood')
    expect(await screen.findByText('আব্দুল করিম')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Call আব্দুল করিম/ })).not.toBeInTheDocument()
    expect(screen.queryByText('রুবেল মিয়া')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^O-/ }))
    expect(screen.getByText('ফারহানা ইয়াসমিন')).toBeInTheDocument()
    expect(screen.queryByText('আব্দুল করিম')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /I want to give blood/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Name'), 'নতুন দাতা')
    await userEvent.type(within(dialog).getByLabelText('Phone'), '01799999999')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/The committee will check/)).toBeInTheDocument()
  })

  it('shows phone numbers to members', async () => {
    renderAt('/c/gunaighor/blood', member)
    expect(await screen.findByRole('link', { name: /Call আব্দুল করিম/ })).toHaveAttribute('href', 'tel:01711000001')
  })

  it('lets the committee approve offers and record a donation', async () => {
    renderAt('/c/gunaighor/admin/blood', admin)
    const card = (await screen.findByText('রুবেল মিয়া')).closest('div.flex') as HTMLElement
    await userEvent.click(within(card).getByRole('button', { name: 'Add to list' }))
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: /Gave blood today/ })[0])
    expect(await screen.findByText(/can give again from/)).toBeInTheDocument()
  })
})
