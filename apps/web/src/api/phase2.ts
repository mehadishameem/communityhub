import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useSlug } from './hooks'

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export type BloodGroup = (typeof BLOOD_GROUPS)[number]

export interface Donor {
  id: string
  name: string
  /** Only for people logged in to this community. */
  phone?: string
  village: string
  bloodGroup: BloodGroup
  lastDonated: string
  /** When they can give again (3 months after the last time). */
  nextDate: string
  available: boolean
  canGive: boolean
  status: 'active' | 'pending'
  note?: string
}

export type HelpKind = 'medical' | 'education' | 'food' | 'housing' | 'other'
export type HelpStatus = 'new' | 'reviewing' | 'approved' | 'declined' | 'helped'
export interface HelpRequest {
  id: string
  name: string
  phone: string
  village: string
  kind: HelpKind
  /** Poisha. */
  amountNeeded: number
  story: string
  date: string
  status: HelpStatus
  decisionNote?: string
  helped?: { amount: number; date: string; fund: string }
}
export interface HelpStats {
  year: number
  families: number
  amount: number
}

export interface Meeting {
  id: string
  title: string
  date: string
  time: string
  place: string
  agenda: string
  minutes?: string
  attending: string[]
}
export interface Poll {
  id: string
  question: string
  options: { id: string; label: string; votes: number }[]
  closes: string
  closed: boolean
  /** The option the logged-in person chose, if they voted. */
  myVote?: string
  totalVoters: number
  members: number
}

const c = (slug: string, path: string) => `/communities/${slug}${path}`

export const useDonors = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'donors'], queryFn: () => api<Donor[]>(c(slug, '/blood/donors')) })
}
export const useHelpRequests = (enabled = true) => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'help'], queryFn: () => api<HelpRequest[]>(c(slug, '/help')), enabled })
}
export const useHelpStats = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'help-stats'], queryFn: () => api<HelpStats>(c(slug, '/help/stats')) })
}
export const useMeetings = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'meetings'], queryFn: () => api<Meeting[]>(c(slug, '/meetings')) })
}
export const usePolls = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'polls'], queryFn: () => api<Poll[]>(c(slug, '/polls')) })
}

/** Any phase-2 change; refreshes this community's lists in the background. */
export const useP2Request = () => {
  const slug = useSlug()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ path, method = 'POST', body }: { path: string; method?: string; body?: unknown }) => api<unknown>(c(slug, path), { method, body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
}
