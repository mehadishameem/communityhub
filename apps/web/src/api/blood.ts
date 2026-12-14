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
  /** Only for the committee. */
  note?: string
}

export const useDonors = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'donors'], queryFn: () => api<Donor[]>(`/communities/${slug}/blood/donors`) })
}

/** Any change to the donor list; refreshes the list afterwards. */
export const useDonorRequest = () => {
  const slug = useSlug()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ path, method = 'POST', body }: { path: string; method?: string; body?: unknown }) => api<unknown>(`/communities/${slug}${path}`, { method, body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [slug, 'donors'] }),
  })
}
