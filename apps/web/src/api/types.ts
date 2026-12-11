export type ModuleKey =
  | 'members'
  | 'dues'
  | 'donations'
  | 'expenses'
  | 'reports'
  | 'notices'
  | 'campaigns'
  | 'funds'

export type RoleKey = 'owner' | 'admin' | 'treasurer' | 'member'

export type Permission =
  | 'members.manage'
  | 'payments.record'
  | 'payments.approve'
  | 'expenses.create'
  | 'reports.view'
  | 'settings.manage'

export interface PaymentMethod {
  id: string
  type: 'bkash' | 'nagad' | 'bank' | 'cash'
  label: string
  account: string
  note?: string
}

export interface Community {
  slug: string
  name: { en: string; bn: string }
  tagline: { en: string; bn: string }
  logoText: string
  brand: string
  accent: string
  locale: 'en' | 'bn'
  currency: 'BDT'
  monthlyDue: number // poisha
  modules: Record<ModuleKey, boolean>
  visibility: { contributions: 'public' | 'members'; finances: 'public' | 'members' }
  contact: { phones: { name: string; number: string }[]; email: string; address: string; hours: string }
  paymentMethods: PaymentMethod[]
}

export interface Member {
  id: string
  memberNo: string
  name: string
  phone: string
  village: string
  bloodGroup: string
  category: 'general' | 'life' | 'student'
  joinedAt: string
  status: 'active' | 'inactive'
}

export type DueStatus = 'due' | 'paid' | 'waived'

export interface Due {
  id: string
  memberId: string
  year: number
  month: number // 1-12
  amount: number // poisha
  status: DueStatus
}

export interface Payment {
  id: string
  memberId: string
  dueIds: string[]
  amount: number
  method: PaymentMethod['type']
  txnRef: string
  status: 'submitted' | 'approved' | 'rejected'
  fund: string
  paidAt: string
  recordedBy: string
}

export interface Expense {
  id: string
  title: string
  date: string
  description: string
  amount: number
  category: string
  fund: string
  receiptName?: string
  createdBy: string
}

export interface Donation {
  id: string
  donorName: string
  amount: number
  campaignId?: string
  fund: string
  method: PaymentMethod['type']
  date: string
  anonymous: boolean
}

export interface Notice {
  id: string
  title: string
  body: string
  date: string
  pinned: boolean
}

export interface Campaign {
  id: string
  title: string
  description: string
  goal: number
  raised: number
  endsAt: string
}

export interface Fund {
  id: string
  name: string
  balance: number
}

export interface Summary {
  year: number
  collected: number
  donations: number
  spent: number
  balance: number
  outstanding: number
  members: number
  membersPaid: number
  monthly: { month: number; collected: number; spent: number }[]
  topContributors: { memberId: string; name: string; total: number }[]
  topOutstanding: { memberId: string; name: string; total: number }[]
}

export interface Session {
  name: string
  role: RoleKey
  memberId?: string
}
