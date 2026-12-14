import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { api, ApiError } from './client'
import type {
  TeamMember,
  Campaign, Community, DirectoryEntry, PlatformCommunity, Donation, Due, Expense, Fund, Member, Notice, Payment, Pledge, Summary,
} from './types'

export const useSlug = () => useParams().slug ?? 'gunaighor'

const c = (slug: string, path: string) => `/communities/${slug}${path}`

export const useCommunity = () => {
  const slug = useSlug()
  return useQuery({
    queryKey: [slug, 'community'],
    queryFn: async () => {
      const data = await api<Community>(c(slug, '/public'))
      // Never keep a half answer: every page reads the name, colours and modules from this.
      if (!data?.name || !data.modules) throw new ApiError(503, 'The server is starting. Please try again in a moment.')
      return data
    },
  })
}

export const useMembers = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'members'], queryFn: () => api<Member[]>(c(slug, '/members')) })
}

export const useDues = (q: { year?: number; month?: number; memberId?: string; status?: Due['status'] }) => {
  const slug = useSlug()
  const qs = new URLSearchParams(
    Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
  ).toString()
  return useQuery({
    queryKey: [slug, 'dues', q],
    queryFn: () => api<Due[]>(c(slug, `/dues?${qs}`)),
    enabled: q.memberId !== '',
  })
}

export const usePayments = (q: { status?: Payment['status']; memberId?: string } = {}) => {
  const slug = useSlug()
  const qs = new URLSearchParams(
    Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
  ).toString()
  return useQuery({ queryKey: [slug, 'payments', q], queryFn: () => api<Payment[]>(c(slug, `/payments?${qs}`)) })
}

export const useExpenses = (opts: { enabled?: boolean } = {}) => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'expenses'], queryFn: () => api<Expense[]>(c(slug, '/expenses')), enabled: opts.enabled ?? true })
}

/** Confirmed gifts only, unless `all` (the approvals page also needs the ones waiting for a check). */
export const useDonations = (opts: { all?: boolean } = {}) => {
  const slug = useSlug()
  return useQuery({
    queryKey: [slug, 'donations'],
    queryFn: () => api<Donation[]>(c(slug, '/donations')),
    select: opts.all ? undefined : (list: Donation[]) => list.filter((d) => !d.status || d.status === 'approved'),
  })
}

export const useNotices = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'notices'], queryFn: () => api<Notice[]>(c(slug, '/notices')) })
}

export const useCampaigns = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'campaigns'], queryFn: () => api<Campaign[]>(c(slug, '/campaigns')) })
}

export const useFunds = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'funds'], queryFn: () => api<Fund[]>(c(slug, '/funds')) })
}

export const useSummary = (year: number) => {
  const slug = useSlug()
  return useQuery({
    queryKey: [slug, 'summary', year],
    queryFn: () => api<Summary>(c(slug, `/reports/summary?year=${year}`)),
  })
}

/** Years that have money records, newest first (this year at least). */
export const useYears = () => {
  const now = Number(new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 4))
  const { data } = useSummary(now)
  return data?.years?.length ? data.years : [now, now - 1]
}


/**
 * Changes every cached list under `key` right away, so the screen updates before the
 * server answers. Returns `restore`, which puts the old lists back on error.
 */
async function optimistic<T>(qc: QueryClient, key: unknown[], map: (x: T) => T) {
  await qc.cancelQueries({ queryKey: key })
  const before = qc.getQueriesData<T[]>({ queryKey: key })
  qc.setQueriesData<T[]>({ queryKey: key }, (list) => (Array.isArray(list) ? list.map(map) : list))
  return { restore: () => before.forEach(([k, v]) => qc.setQueryData(k, v)) }
}

/** A POST/PATCH that refreshes everything for this community afterwards. */
export const useCommunityMutation = <TBody, TResult = unknown>(path: string, method = 'POST') => {
  const slug = useSlug()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: TBody) => api<TResult>(c(slug, path), { method, body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
}

export const usePaymentAction = () => {
  const slug = useSlug()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api<Payment>(c(slug, `/payments/${id}/${action}`), { method: 'POST' }),
    // Show the new status at once; put the old lists back if the server says no.
    onMutate: ({ id, action }) =>
      optimistic<Payment>(qc, [slug, 'payments'], (p) => (p.id === id ? { ...p, status: action === 'approve' ? 'approved' : 'rejected' } : p)),
    onError: (_e, _v, ctx) => ctx?.restore(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
}

export const useDonationAction = () => {
  const slug = useSlug()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api<Donation>(c(slug, `/donations/${id}/${action}`), { method: 'POST' }),
    onMutate: ({ id, action }) =>
      optimistic<Donation>(qc, [slug, 'donations'], (d) => (d.id === id ? { ...d, status: action === 'approve' ? 'approved' : 'rejected' } : d)),
    onError: (_e, _v, ctx) => ctx?.restore(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
}

/** Any change under this community (edit, reverse, waive...), then refresh everything. */
export const useCommunityRequest = () => {
  const slug = useSlug()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ path, method = 'POST', body }: { path: string; method?: string; body?: unknown }) => api<unknown>(c(slug, path), { method, body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [slug] })
    },
  })
}

export const usePledges = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'pledges'], queryFn: () => api<Pledge[]>(c(slug, '/pledges')) })
}

export const useTeam = () => {
  const slug = useSlug()
  return useQuery({ queryKey: [slug, 'team'], queryFn: () => api<TeamMember[]>(c(slug, '/team')) })
}

/** Totals since the start (falls back to the year's numbers if the API is older). */
export const allTime = (s: Summary) => s.allTime ?? { collected: s.collected, donations: s.donations, spent: s.spent, balance: s.balance }

/** Public list of communities (CommunityHub home page). */
export const useDirectory = () => useQuery({ queryKey: ['directory'], queryFn: () => api<DirectoryEntry[]>('/communities') })

/** CommunityHub administrators: every community, newest first. */
export const usePlatformCommunities = (status?: PlatformCommunity['status']) =>
  useQuery({ queryKey: ['platform', status ?? 'all'], queryFn: () => api<PlatformCommunity[]>(`/platform/communities${status ? `?status=${status}` : ''}`) })

export const usePlatformReview = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; status?: PlatformCommunity['status']; note?: string; domains?: string[] }) =>
      api<PlatformCommunity>(`/platform/communities/${id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform'] })
      qc.invalidateQueries({ queryKey: ['directory'] })
    },
  })
}

/** What the live site has switched on (Google sign-in, email reset codes). */
export const useSiteConfig = () =>
  useQuery({ queryKey: ['site-config'], queryFn: () => api<{ googleClientId?: string; emailReset: boolean }>('/config'), staleTime: 6 * 3600_000 })
