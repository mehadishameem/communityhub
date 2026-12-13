import type { Community, Donation, Due, Expense, Fund, Member, Notice, Payment, Pledge, Campaign, Summary, TeamMember } from '../api/types'
import {
  CURRENT_YEAR,
  seedCampaigns,
  seedCommunity,
  seedDonations,
  seedDuesAndPayments,
  seedExpenses,
  seedFunds,
  seedMembers,
  seedNotices,
  seedPledges,
  seedTeam,
} from './data'

export interface DB {
  community: Community
  members: Member[]
  dues: Due[]
  payments: Payment[]
  expenses: Expense[]
  donations: Donation[]
  notices: Notice[]
  campaigns: Campaign[]
  funds: Fund[]
  pledges: Pledge[]
  team: TeamMember[]
  /** Passwords by team member id. Prototype only: the real backend stores bcrypt hashes. */
  passwords: Record<string, string>
  /** Open reset codes by phone. Prototype only. */
  resetCodes: Record<string, string>
}

const STORAGE_KEY = 'communityhub-demo-db-v6'

export const createSeed = (): DB => {
  const community = seedCommunity()
  const members = seedMembers()
  const { dues, payments } = seedDuesAndPayments(members, community.monthlyDue)
  return {
    community,
    members,
    dues,
    payments,
    expenses: seedExpenses(),
    donations: seedDonations(),
    notices: seedNotices(),
    campaigns: seedCampaigns(),
    funds: seedFunds(),
    pledges: seedPledges(),
    team: seedTeam(),
    passwords: { t1: 'demo-password', t2: 'demo-password', t3: 'demo-password' },
    resetCodes: {},
  }
}

const canPersist = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'

const load = (): DB => {
  if (canPersist()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) return JSON.parse(raw) as DB
    } catch {
      /* fall through to seed */
    }
  }
  return createSeed()
}

export let db: DB = load()

export const save = () => {
  if (canPersist()) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
}

export const resetDb = () => {
  db = createSeed()
  save()
}

let counter = 0
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`

export const fundBalances = (): Fund[] =>
  db.funds.map((f) => {
    const inflow =
      db.payments.filter((p) => p.status === 'approved' && p.fund === f.id).reduce((s, p) => s + p.amount, 0) +
      db.donations.filter((d) => d.fund === f.id).reduce((s, d) => s + d.amount, 0)
    const outflow = db.expenses.filter((e) => e.fund === f.id).reduce((s, e) => s + e.amount, 0)
    return { ...f, balance: inflow - outflow }
  })

export const summary = (year = CURRENT_YEAR): Summary => {
  const approved = db.payments.filter((p) => p.status === 'approved' && p.paidAt.startsWith(String(year)))
  const yearDonations = db.donations.filter((d) => (!d.status || d.status === 'approved') && d.date.startsWith(String(year)))
  const yearExpenses = db.expenses.filter((e) => e.date.startsWith(String(year)))
  const yearDues = db.dues.filter((d) => d.year === year)
  const collected = approved.reduce((s, p) => s + p.amount, 0)
  const donations = yearDonations.reduce((s, d) => s + d.amount, 0)
  const spent = yearExpenses.reduce((s, e) => s + e.amount, 0)
  const outstanding = yearDues.filter((d) => d.status === 'due').reduce((s, d) => s + d.amount, 0)
  const name = (id: string) => db.members.find((m) => m.id === id)?.name ?? '—'

  const byMember = (list: { memberId: string; amount: number }[]) => {
    const map = new Map<string, number>()
    list.forEach((x) => map.set(x.memberId, (map.get(x.memberId) ?? 0) + x.amount))
    return [...map.entries()]
      .map(([memberId, total]) => ({ memberId, name: name(memberId), total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
  }

  const activeMembers = db.members.filter((m) => m.status === 'active')
  const permanent = activeMembers.filter((m) => m.type === 'permanent')
  // Permanent members with nothing outstanding for the year
  const owing = new Set(yearDues.filter((d) => d.status === 'due').map((d) => d.memberId))
  const membersPaid = permanent.filter((m) => !owing.has(m.id)).length
  const contributors = new Set(yearDonations.map((d) => d.memberId ?? d.donorName)).size

  return {
    years: [CURRENT_YEAR, CURRENT_YEAR - 1],
    year,
    collected,
    donations,
    spent,
    balance: collected + donations - spent,
    allTime: (() => {
      const c = db.payments.filter((p) => p.status === 'approved').reduce((x, p) => x + p.amount, 0)
      const d = db.donations.filter((x) => !x.status || x.status === 'approved').reduce((x, y) => x + y.amount, 0)
      const e = db.expenses.reduce((x, y) => x + y.amount, 0)
      return { collected: c, donations: d, spent: e, balance: c + d - e, outstanding: db.dues.filter((x) => x.status === 'due').reduce((x, y) => x + y.amount, 0) }
    })(),
    outstanding,
    members: activeMembers.length,
    permanentMembers: permanent.length,
    supporters: activeMembers.length - permanent.length,
    membersPaid,
    contributors,
    pledgedOutstanding: db.pledges.filter((p) => p.status === 'pending' || p.status === 'partial').reduce((s, p) => s + p.amount - p.paid, 0),
    monthly: Array.from({ length: 12 }, (_, i) => {
      const mm = `${year}-${String(i + 1).padStart(2, '0')}`
      return {
        month: i + 1,
        collected:
          approved.filter((p) => p.paidAt.startsWith(mm)).reduce((s, p) => s + p.amount, 0) +
          yearDonations.filter((d) => d.date.startsWith(mm)).reduce((s, d) => s + d.amount, 0),
        spent: yearExpenses.filter((e) => e.date.startsWith(mm)).reduce((s, e) => s + e.amount, 0),
      }
    }),
    topContributors: byMember(approved),
    topOutstanding: byMember(yearDues.filter((d) => d.status === 'due')),
  }
}
