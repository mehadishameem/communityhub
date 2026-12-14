export type ModuleKey =
  | 'members'
  | 'dues'
  | 'donations'
  | 'expenses'
  | 'reports'
  | 'notices'
  | 'campaigns'
  | 'funds'
  | 'blood'

export type RoleKey = 'owner' | 'admin' | 'treasurer' | 'member'

export type Permission =
  | 'members.manage'
  | 'payments.record'
  | 'payments.approve'
  | 'expenses.create'
  | 'reports.view'
  | 'settings.manage'

/** How a payment was made. 'bkash' and 'nagad' are older records (shown as mobile banking). */
export type PayMethod = 'cash' | 'mobile' | 'bank' | 'bkash' | 'nagad'

/** An account people can pay into (shown on the donate page). */
export interface PaymentMethod {
  id: string
  type: PayMethod
  label: string
  account: string
  note?: string
}

/** Text in both languages, written by the community. */
export interface L {
  en: string
  bn: string
}

export type ServiceIcon = 'relief' | 'education' | 'health' | 'blood' | 'water' | 'elderly' | 'mosque' | 'sports'

export interface HomeContent {
  headline: L
  intro: L
  foundedYear: number
  story: L
  quote: { text: L; by: L }
  services: { icon: ServiceIcon; title: L; body: L }[]
  impact: { value: string; label: L }[]
  stories: { date: string; tag: L; title: L; body: L }[]
  committee: { name: string; role: L; phone?: string }[]
  faqs: { q: L; a: L }[]
}

export interface Community {
  slug: string
  /** pending = waiting for CommunityHub approval. */
  status?: 'pending' | 'active'
  /** Shown in the public list of communities. */
  listed?: boolean
  name: { en: string; bn: string }
  tagline: { en: string; bn: string }
  logoText: string
  /** Uploaded logo as an image URL (a data URL in the prototype). Falls back to logoText. */
  logoUrl?: string
  brand: string
  accent: string
  locale: 'en' | 'bn'
  currency: 'BDT'
  monthlyDue: number // poisha
  /** Fund that monthly dues go into (fund key). */
  duesFund?: string
  /** First month (YYYY-MM) permanent members owe dues; empty = from when they become permanent. */
  duesFrom?: string
  modules: Record<ModuleKey, boolean>
  visibility: { contributions: 'public' | 'members'; finances: 'public' | 'members' }
  contact: { phones: { name: string; number: string }[]; email: string; address: string; hours: string; mapUrl?: string }
  paymentMethods: PaymentMethod[]
  content: HomeContent
}

export interface Member {
  id: string
  memberNo: string
  name: string
  phone: string
  village: string
  bloodGroup: string
  /** permanent = pays a fixed amount every month; supporter = gives whenever they can */
  type: 'permanent' | 'supporter'
  joinedAt: string
  status: 'active' | 'inactive' | 'pending'
  /** First day monthly dues apply (when they started paying). */
  duesSince?: string
}

export type DueStatus = 'due' | 'paid' | 'waived'

export interface Due {
  id: string
  memberId: string
  year: number
  month: number // 1-12
  amount: number // poisha
  status: DueStatus
  /** Why it was waived or its amount changed. */
  note?: string
  /** Added because the member paid ahead. */
  advance?: boolean
}

export interface Payment {
  id: string
  memberId: string
  dueIds: string[]
  amount: number
  method: PayMethod
  txnRef: string
  status: 'submitted' | 'approved' | 'rejected' | 'reversed'
  fund: string
  paidAt: string
  recordedBy: string
  reverseReason?: string
  reversedBy?: string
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
  /** A receipt file can be opened. */
  hasReceipt?: boolean
  createdBy: string
}

/** A one-time contribution, from a member or anyone else. */
export interface Donation {
  id: string
  donorName: string
  memberId?: string
  phone?: string
  note?: string
  txnRef?: string
  amount: number
  campaignId?: string
  fund: string
  method: PayMethod
  date: string
  anonymous: boolean
  pledgeId?: string
  /** Gifts reported on the website wait for a treasurer's check. Missing means confirmed. */
  status?: 'submitted' | 'approved' | 'rejected' | 'reversed'
  reverseReason?: string
}

/** A promise to give: stays pending until the money actually arrives. */
export interface Pledge {
  id: string
  donorName: string
  memberId?: string
  phone?: string
  amount: number
  paid: number
  campaignId?: string
  fund: string
  dueDate?: string
  createdAt: string
  status: 'pending' | 'partial' | 'paid' | 'cancelled'
  note?: string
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
  /** Closed early by an admin; stays visible in history but takes no new money. */
  closed?: boolean
  /** Which fund money for this appeal goes into */
  fund?: string
}

export interface Fund {
  id: string
  name: string
  balance: number
}

export interface Summary {
  year: number
  /** Years that have money records, newest first. */
  years?: number[]
  collected: number
  donations: number
  spent: number
  /** Money in hand: everything received minus everything spent, all years. */
  balance: number
  /** Since the community started (all years, imported records included). */
  allTime?: { collected: number; donations: number; spent: number; balance: number; outstanding?: number }
  outstanding: number
  members: number
  permanentMembers: number
  supporters: number
  membersPaid: number
  contributors: number
  pledgedOutstanding: number
  monthly: { month: number; collected: number; spent: number }[]
  topContributors: { memberId: string; name: string; total: number }[]
  topOutstanding: { memberId: string; name: string; total: number }[]
}

/** A person who can log in to manage the community (not every member). */
export interface TeamMember {
  id: string
  name: string
  phone: string
  /** Optional. Used for free password-reset codes by email. */
  email?: string
  role: RoleKey
  status: 'active' | 'invited'
  memberId?: string
  invitedAt?: string
  lastLoginAt?: string
  /** Only present while an invite is open. The real backend stores a hash and sends the link by SMS. */
  inviteToken?: string
}

export interface Session {
  name: string
  role: RoleKey
  memberId?: string
  /** The community this login belongs to (one login per browser at a time). */
  community?: string
  /** Runs CommunityHub itself: approves new communities. */
  platformAdmin?: boolean
}

/** A community in the public list on CommunityHub's home page. */
export interface DirectoryEntry {
  slug: string
  name: { en: string; bn: string }
  tagline?: { en: string; bn: string }
  logoText: string
  logoUrl?: string
  brand: string
}

/** A community as CommunityHub administrators see it. */
export interface PlatformCommunity {
  id: string
  slug: string
  name: { en: string; bn: string }
  status: 'pending' | 'active' | 'rejected' | 'closed'
  listed: boolean
  domains: string[]
  createdAt: string
  reviewedAt?: string
  reviewNote?: string
  members: number
  owners: { name: string; phone?: string; email?: string }[]
}
