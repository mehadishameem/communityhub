import type {
  Campaign,
  Community,
  Donation,
  Due,
  Expense,
  Fund,
  Member,
  Notice,
  Payment,
} from '../api/types'

/** Sample data for the prototype. Every amount is in poisha (1 Taka = 100 poisha). */

export const TODAY = new Date('2026-12-12')
export const CURRENT_YEAR = 2026
export const CURRENT_MONTH = 12

export const seedCommunity = (): Community => ({
  slug: 'gunaighor',
  name: { en: 'Gunaighor Community Foundation', bn: 'গুনাইঘর কমিউনিটি ফাউন্ডেশন' },
  tagline: {
    en: 'Neighbours helping neighbours since 2019',
    bn: '২০১৯ সাল থেকে প্রতিবেশীর পাশে প্রতিবেশী',
  },
  logoText: 'GCF',
  brand: '#0f766e',
  accent: '#f59e0b',
  locale: 'bn',
  currency: 'BDT',
  monthlyDue: 50000,
  modules: {
    members: true,
    dues: true,
    donations: true,
    expenses: true,
    reports: true,
    notices: true,
    campaigns: true,
    funds: true,
  },
  visibility: { contributions: 'public', finances: 'public' },
  contact: {
    phones: [
      { name: 'President', number: '01700-000001' },
      { name: 'Treasurer', number: '01700-000002' },
      { name: 'Secretary', number: '01700-000003' },
    ],
    email: 'info@example.org',
    address: 'Gunaighor North, Debidwar, Cumilla',
    hours: '10 AM – 5 PM',
  },
  paymentMethods: [
    { id: 'pm1', type: 'bkash', label: 'bKash (Personal)', account: '01700-000010', note: 'Send Money, then submit the TrxID' },
    { id: 'pm2', type: 'nagad', label: 'Nagad', account: '01700-000011' },
    { id: 'pm3', type: 'bank', label: 'Sample Bank PLC', account: '0000 0000 0000 0000', note: 'Debidwar branch' },
    { id: 'pm4', type: 'cash', label: 'Cash', account: 'Pay the treasurer in person' },
  ],
})

const NAMES = [
  'Abdul Karim', 'Rahima Begum', 'Mizanur Rahman', 'Nasima Akter', 'Shafiqul Islam',
  'Farhana Yasmin', 'Jahangir Alam', 'Taslima Khatun', 'Rafiqul Hasan', 'Sumaiya Rahman',
  'Kamal Hossain', 'Ayesha Siddika', 'Monirul Haque', 'Shirin Sultana', 'Habibur Rahman',
  'Nusrat Jahan', 'Anwar Hossain', 'Salma Begum', 'Sohel Rana', 'Mahmuda Khanam',
  'Delwar Hossain', 'Ruksana Parvin', 'Imran Kabir', 'Tahmina Akter',
]
const VILLAGES = ['Gunaighor North', 'Gunaighor South', 'Debidwar', 'Barashalghar']
const BLOOD = ['A+', 'B+', 'O+', 'AB+', 'A-', 'O-', 'B-']

export const seedMembers = (): Member[] =>
  NAMES.map((name, i) => ({
    id: `m${i + 1}`,
    memberNo: `GCF-${String(i + 1).padStart(3, '0')}`,
    name,
    phone: `01${7 + (i % 3)}00-${String(100000 + i * 731).slice(0, 6)}`,
    village: VILLAGES[i % VILLAGES.length],
    bloodGroup: BLOOD[i % BLOOD.length],
    category: i % 7 === 0 ? 'life' : i % 5 === 0 ? 'student' : 'general',
    joinedAt: `20${19 + (i % 6)}-0${(i % 9) + 1}-15`,
    status: i === 23 ? 'inactive' : 'active',
  }))

/** Deterministic "has this member paid this month" so the demo looks realistic. */
const paidPattern = (memberIdx: number, month: number) => {
  if (memberIdx % 6 === 5) return month <= 6 // falls behind mid-year
  if (month === CURRENT_MONTH) return (memberIdx * 3) % 5 < 2
  if (memberIdx % 9 === 4) return month % 3 !== 0
  return true
}

export const seedDuesAndPayments = (members: Member[], monthlyDue: number) => {
  const dues: Due[] = []
  const payments: Payment[] = []
  members.forEach((m, idx) => {
    for (let month = 1; month <= CURRENT_MONTH; month++) {
      const id = `d-${m.id}-${CURRENT_YEAR}-${month}`
      const amount = m.category === 'student' ? monthlyDue / 2 : monthlyDue
      const paid = paidPattern(idx, month)
      dues.push({ id, memberId: m.id, year: CURRENT_YEAR, month, amount, status: paid ? 'paid' : 'due' })
      if (paid) {
        payments.push({
          id: `p-${m.id}-${month}`,
          memberId: m.id,
          dueIds: [id],
          amount,
          method: idx % 3 === 0 ? 'cash' : idx % 3 === 1 ? 'bkash' : 'nagad',
          txnRef: idx % 3 === 0 ? '' : `TX${(idx + 1) * 1000 + month}`,
          status: 'approved',
          fund: 'general',
          paidAt: `${CURRENT_YEAR}-${String(month).padStart(2, '0')}-${String(5 + (idx % 20)).padStart(2, '0')}`,
          recordedBy: 'Treasurer',
        })
      }
    }
  })
  // Two member-submitted payments waiting for approval
  const pendingFor = [members[5], members[13]]
  pendingFor.forEach((m, i) => {
    const due = dues.find((d) => d.memberId === m.id && d.status === 'due')
    if (!due) return
    payments.push({
      id: `p-pending-${i}`,
      memberId: m.id,
      dueIds: [due.id],
      amount: due.amount,
      method: 'bkash',
      txnRef: `BK8${i}H2K${i}9Q`,
      status: 'submitted',
      fund: 'general',
      paidAt: '2026-12-10',
      recordedBy: m.name,
    })
  })
  return { dues, payments }
}

export const seedExpenses = (): Expense[] => [
  { id: 'e1', title: 'Winter blankets for 60 families', date: '2026-12-02', description: 'Bought from Cumilla wholesale market', amount: 2100000, category: 'Relief', fund: 'general', receiptName: 'blankets-invoice.pdf', createdBy: 'Treasurer' },
  { id: 'e2', title: 'Medical help: Rahim Uddin surgery', date: '2026-11-18', description: 'Approved in November meeting', amount: 800000, category: 'Welfare', fund: 'zakat', receiptName: 'hospital-bill.pdf', createdBy: 'Treasurer' },
  { id: 'e3', title: 'Scholarship: 5 SSC students', date: '2026-10-05', description: '৳2,000 each', amount: 1000000, category: 'Education', fund: 'general', receiptName: 'scholarship-list.pdf', createdBy: 'Secretary' },
  { id: 'e4', title: 'Tube-well repair, south para', date: '2026-08-21', description: 'New pump head and pipe', amount: 650000, category: 'Infrastructure', fund: 'general', receiptName: 'tubewell.pdf', createdBy: 'Treasurer' },
  { id: 'e5', title: 'Flood relief food packs', date: '2026-07-02', description: 'Rice, lentils, oil for 80 families', amount: 3600000, category: 'Relief', fund: 'flood', receiptName: 'relief-packs.pdf', createdBy: 'Treasurer' },
  { id: 'e6', title: 'Iftar mahfil', date: '2026-03-14', description: 'Community iftar, 250 people', amount: 1200000, category: 'Events', fund: 'general', receiptName: 'iftar.pdf', createdBy: 'Secretary' },
  { id: 'e7', title: 'Office rent, Jan to Jun', date: '2026-01-10', description: '', amount: 600000, category: 'Operations', fund: 'general', createdBy: 'Treasurer' },
]

export const seedDonations = (): Donation[] => [
  { id: 'dn1', donorName: 'Expatriate members, Saudi Arabia', amount: 5000000, campaignId: 'c1', fund: 'flood', method: 'bank', date: '2026-06-28', anonymous: false },
  { id: 'dn2', donorName: 'Anonymous', amount: 1000000, fund: 'zakat', method: 'bkash', date: '2026-04-02', anonymous: true },
  { id: 'dn3', donorName: 'Local business association', amount: 2500000, campaignId: 'c2', fund: 'general', method: 'bank', date: '2026-11-20', anonymous: false },
  { id: 'dn4', donorName: 'Nazmul Huda', amount: 300000, campaignId: 'c2', fund: 'general', method: 'nagad', date: '2026-12-08', anonymous: false },
]

export const seedNotices = (): Notice[] => [
  { id: 'n1', title: 'Blanket distribution on 20 December', body: 'Distribution starts 9 AM at the primary school field. Bring your token card.', date: '2026-12-10', pinned: true },
  { id: 'n2', title: 'Monthly meeting: Friday after Jumu’ah', body: 'Agenda: winter relief, scholarship applications, 2027 budget.', date: '2026-12-06', pinned: false },
  { id: 'n3', title: 'December dues are open', body: 'Pay by bKash or cash to the treasurer before the 15th.', date: '2026-12-01', pinned: false },
]

export const seedCampaigns = (): Campaign[] => [
  { id: 'c1', title: 'Flood relief 2026', description: 'Food and clean water for families hit by the July floods.', goal: 8000000, raised: 7400000, endsAt: '2026-08-31' },
  { id: 'c2', title: 'Winter blankets for 100 families', description: 'Each blanket costs ৳700. Help us reach every household in need.', goal: 7000000, raised: 4300000, endsAt: '2026-12-31' },
]

export const seedFunds = (): Fund[] => [
  { id: 'general', name: 'General fund', balance: 0 },
  { id: 'zakat', name: 'Zakat fund', balance: 0 },
  { id: 'flood', name: 'Flood relief fund', balance: 0 },
]
