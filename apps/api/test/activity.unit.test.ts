import { describe, expect, it } from 'vitest'
import { Types } from 'mongoose'
import { canonical, chainHash, csvCell, diff, groupOf, redact } from '../src/modules/activity/format.js'

describe('activity record helpers', () => {
  it('lists each changed field with its old and new value', () => {
    const before = { _id: 'x', title: 'বন্যার্তদের খাদ্যসামগ্রী', amount: 1250000, fund: 'general', receipt: { name: 'a.pdf' }, updatedAt: new Date('2026-01-01') }
    const after = { _id: 'x', title: 'বন্যার্তদের খাদ্যসামগ্রী', amount: 1350000, fund: 'relief', receipt: { name: 'b.pdf' }, updatedAt: new Date('2026-02-01') }
    expect(diff(before, after)).toEqual([
      { field: 'amount', before: 1250000, after: 1350000 },
      { field: 'fund', before: 'general', after: 'relief' },
      { field: 'receipt.name', before: 'a.pdf', after: 'b.pdf' },
    ])
  })

  it('shows created and deleted records as changes from or to nothing', () => {
    expect(diff(undefined, { name: 'Karim' })).toEqual([{ field: 'name', before: null, after: 'Karim' }])
    expect(diff({ name: 'Karim' }, undefined)).toEqual([{ field: 'name', before: 'Karim', after: null }])
  })

  it('never stores secrets', () => {
    const r = redact({ name: 'A', passwordHash: 'scrypt$...', nested: { token: 't', refreshHash: 'h', ok: 1 }, list: [{ code: '123456' }] })
    expect(r).toEqual({ name: 'A', passwordHash: '[hidden]', nested: { token: '[hidden]', refreshHash: '[hidden]', ok: 1 }, list: [{ code: '[hidden]' }] })
    expect(diff({ passwordHash: 'old' }, { passwordHash: 'new' })).toEqual([])
  })

  it('turns ids and dates into plain text', () => {
    const id = new Types.ObjectId()
    expect(redact({ id, at: new Date('2026-12-12T00:00:00Z') })).toEqual({ id: String(id), at: '2026-12-12T00:00:00.000Z' })
  })

  it('hashes the same record the same way whatever the key order, and differently after any change', () => {
    expect(canonical({ b: 1, a: { d: 2, c: 3 } })).toBe(canonical({ a: { c: 3, d: 2 }, b: 1 }))
    const h1 = chainHash('s'.repeat(32), 'genesis', { amount: 100 })
    expect(chainHash('s'.repeat(32), 'genesis', { amount: 100 })).toBe(h1)
    expect(chainHash('s'.repeat(32), 'genesis', { amount: 101 })).not.toBe(h1)
    expect(chainHash('s'.repeat(32), 'other', { amount: 100 })).not.toBe(h1)
    expect(chainHash('t'.repeat(32), 'genesis', { amount: 100 })).not.toBe(h1)
  })

  it('sorts actions into groups for the filters', () => {
    expect(groupOf('auth.login')).toBe('logins')
    expect(groupOf('expense.update')).toBe('money')
    expect(groupOf('payment.approve')).toBe('money')
    expect(groupOf('pledge.pay')).toBe('money')
    expect(groupOf('member.accept')).toBe('members')
    expect(groupOf('fund.rename')).toBe('settings')
    expect(groupOf('team.role_changed')).toBe('team')
    expect(groupOf('data.activity_exported')).toBe('data')
    expect(groupOf('something.else')).toBe('other')
  })

  it('writes safe CSV cells', () => {
    expect(csvCell('a "quote"')).toBe('"a ""quote"""')
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell(null)).toBe('""')
  })
})
