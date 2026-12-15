import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import { useCommunity, useSlug } from './hooks'
import type { Donation, Member, Payment } from './types'
import type { Donor } from './blood'
import { can, useSession } from '../lib/session'

const EVERY = 30_000

/**
 * Requests waiting for someone on the committee, counted per kind. Each person only gets the kinds
 * they can act on (a treasurer sees payments and gifts, not member applications). Checked every
 * 30 seconds while the dashboard is open, so new ones show up without a reload.
 */
export function useRequestCounts() {
  const slug = useSlug()
  const { session } = useSession()
  const { data: community } = useCommunity()
  const staff = !!session && session.role !== 'member'
  const money = staff && can(session, 'payments.approve')
  const people = staff && can(session, 'members.manage')
  const on = (m: string) => community?.modules[m as keyof typeof community.modules] !== false

  const payments = useQuery({
    queryKey: [slug, 'payments', { status: 'submitted' }],
    queryFn: () => api<Payment[]>(`/communities/${slug}/payments?status=submitted`),
    enabled: money && on('dues'),
    refetchInterval: EVERY,
  })
  const gifts = useQuery({
    queryKey: [slug, 'donations'],
    queryFn: () => api<Donation[]>(`/communities/${slug}/donations`),
    enabled: money && on('donations'),
    refetchInterval: EVERY,
  })
  const members = useQuery({
    queryKey: [slug, 'members'],
    queryFn: () => api<Member[]>(`/communities/${slug}/members`),
    enabled: people && on('members'),
    refetchInterval: EVERY,
  })
  const donors = useQuery({
    queryKey: [slug, 'donors'],
    queryFn: () => api<Donor[]>(`/communities/${slug}/blood/donors`),
    enabled: people && on('blood'),
    refetchInterval: EVERY,
  })

  const counts = {
    payments: money ? (payments.data?.filter((p) => p.status === 'submitted').length ?? 0) : 0,
    gifts: money ? (gifts.data?.filter((d) => d.status === 'submitted').length ?? 0) : 0,
    members: people ? (members.data?.filter((m) => m.status === 'pending').length ?? 0) : 0,
    donors: people ? (donors.data?.filter((d) => d.status === 'pending').length ?? 0) : 0,
  }
  // True once every count this person gets has loaded, so the first load never looks like new requests.
  const ready = [payments, gifts, members, donors].every((q) => !q.isEnabled || q.data !== undefined || q.isError)
  return { ...counts, ready, approvals: counts.payments + counts.gifts, total: counts.payments + counts.gifts + counts.members + counts.donors }
}

/**
 * Calls onNew when the number of waiting requests goes up while the page is open (not on first load),
 * and shows the number in the browser tab title.
 */
export function useNewRequestAlert(total: number, ready: boolean, onNew: () => void) {
  const last = useRef<number | null>(null)
  const cb = useRef(onNew)
  cb.current = onNew
  useEffect(() => {
    if (!ready) return
    if (last.current !== null && total > last.current) cb.current()
    last.current = total
    const base = document.title.replace(/^\(\d+\) /, '')
    document.title = total ? `(${total}) ${base}` : base
  }, [total, ready])
  useEffect(() => () => { document.title = document.title.replace(/^\(\d+\) /, '') }, [])
}
