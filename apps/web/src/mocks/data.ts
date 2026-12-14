import type {
  TeamMember,
  Campaign,
  Community,
  Donation,
  Due,
  Expense,
  Fund,
  Member,
  Notice,
  Payment,
  Pledge,
} from '../api/types'

/** Sample data for the prototype. Every amount is in poisha (1 Taka = 100 poisha). */

export const TODAY = new Date('2026-12-12')
/** This year in Bangladesh (UTC+6). */
export const CURRENT_YEAR = Number(new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 4))
export const CURRENT_MONTH = 12

export const seedCommunity = (): Community => ({
  slug: 'gunaighor',
  name: { en: 'Gunaighor Community Foundation', bn: 'গুনাইঘর কমিউনিটি ফাউন্ডেশন' },
  tagline: {
    en: 'Neighbours standing by neighbours since 2019',
    bn: '২০১৯ সাল থেকে প্রতিবেশীর পাশে প্রতিবেশী',
  },
  logoText: 'GCF',
  logoUrl: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><circle cx='32' cy='32' r='31' fill='%230b5d3b'/><circle cx='32' cy='32' r='27' fill='none' stroke='%23f6f1e7' stroke-width='1.5' stroke-dasharray='3 3'/><path d='M16 31 32 18l16 13' fill='none' stroke='%23f6f1e7' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'/><path d='M32 46s-10-6-10-12a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 6-10 12-10 12z' fill='%23e0582b'/></svg>",
  brand: '#0b5d3b',
  accent: '#e0582b',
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
    blood: true,
  },
  visibility: { contributions: 'public', finances: 'public' },
  contact: {
    phones: [
      { name: 'সভাপতি', number: '01700-000001' },
      { name: 'কোষাধ্যক্ষ', number: '01700-000002' },
      { name: 'সাধারণ সম্পাদক', number: '01700-000003' },
    ],
    email: 'info@example.org',
    address: 'গুনাইঘর উত্তর, দেবিদ্বার, কুমিল্লা',
    hours: 'সকাল ১০টা – বিকাল ৫টা',
  },
  paymentMethods: [
    { id: 'pm1', type: 'bkash', label: 'বিকাশ (পার্সোনাল)', account: '01700-000010', note: 'সেন্ড মানি করে ট্রানজেকশন আইডি জানান' },
    { id: 'pm2', type: 'nagad', label: 'নগদ', account: '01700-000011' },
    { id: 'pm3', type: 'bank', label: 'Islami Bank PLC', account: '0000 0000 0000 0000', note: 'দেবিদ্বার শাখা' },
    { id: 'pm4', type: 'cash', label: 'নগদ টাকা', account: 'কোষাধ্যক্ষের হাতে সরাসরি' },
  ],
  content: {
    headline: {
      en: 'When a neighbour is in trouble, the neighbourhood answers first.',
      bn: 'প্রতিবেশীর বিপদে প্রথম সাড়া দেয় প্রতিবেশীরাই।',
    },
    intro: {
      en: 'We are a volunteer foundation of Gunaighor families. Every month our members put a little aside, and together it becomes food in a flood, a scholarship for a bright student, or a hospital bill paid on time.',
      bn: 'আমরা গুনাইঘরের পরিবারগুলোর একটি স্বেচ্ছাসেবী ফাউন্ডেশন। সদস্যরা প্রতি মাসে অল্প অল্প করে জমান, আর সেই টাকা একসাথে হয়ে যায় বন্যার সময় খাবার, মেধাবী শিক্ষার্থীর বৃত্তি, কিংবা সময়মতো পরিশোধ করা হাসপাতালের বিল।',
    },
    foundedYear: 2019,
    story: {
      en: 'It started in 2019, when a few young people from the village collected money in a tea stall to pay for a neighbour’s surgery. They realised that what one family cannot carry, thirty families can. Today we are a registered foundation with permanent members who give every month, supporters at home and abroad, and a committee that publishes every Taka in and out.',
      bn: '২০১৯ সালে গ্রামের কয়েকজন তরুণ চায়ের দোকানে বসে এক প্রতিবেশীর অপারেশনের খরচ জোগাড় করেছিলেন। সেদিন তাঁরা বুঝেছিলেন, যে বোঝা এক পরিবার বইতে পারে না, ত্রিশটি পরিবার মিলে তা সহজেই পারে। আজ আমাদের আছেন প্রতি মাসে নিয়মিত চাঁদা দেওয়া স্থায়ী সদস্য, দেশ-বিদেশের শুভাকাঙ্ক্ষী, আর একটি কমিটি যারা প্রতিটি টাকার আয়-ব্যয় সবার সামনে প্রকাশ করে।',
    },
    quote: {
      text: {
        en: 'We do not give charity. We return the kindness this village gave us.',
        bn: 'আমরা দান করি না, এই গ্রাম আমাদের যা দিয়েছে তা-ই ফিরিয়ে দিই।',
      },
      by: { en: 'Founding member', bn: 'একজন প্রতিষ্ঠাতা সদস্য' },
    },
    services: [
      { icon: 'relief', title: { en: 'Disaster relief', bn: 'দুর্যোগে ত্রাণ' }, body: { en: 'Food, clean water and shelter during floods and cold waves.', bn: 'বন্যা ও শৈত্যপ্রবাহে খাবার, বিশুদ্ধ পানি ও আশ্রয়।' } },
      { icon: 'education', title: { en: 'Education support', bn: 'শিক্ষা সহায়তা' }, body: { en: 'Scholarships, exam fees and books for students who need them.', bn: 'অসচ্ছল শিক্ষার্থীদের বৃত্তি, পরীক্ষার ফি ও বই।' } },
      { icon: 'health', title: { en: 'Medical help', bn: 'চিকিৎসা সহায়তা' }, body: { en: 'Help with surgery, medicine and hospital costs for poor families.', bn: 'অসচ্ছল পরিবারের অপারেশন, ওষুধ ও হাসপাতালের খরচে সহায়তা।' } },
      { icon: 'blood', title: { en: 'Blood donors', bn: 'রক্তদাতা দল' }, body: { en: 'A ready list of members by blood group, reachable day and night.', bn: 'রক্তের গ্রুপ অনুযায়ী সদস্যদের তালিকা, দিন-রাত যোগাযোগ করা যায়।' } },
      { icon: 'water', title: { en: 'Village works', bn: 'গ্রাম উন্নয়ন' }, body: { en: 'Tube-wells, small roads and drains repaired with our own hands.', bn: 'নলকূপ, ছোট রাস্তা ও ড্রেন মেরামত, নিজেদের হাতেই।' } },
      { icon: 'elderly', title: { en: 'Elderly and widows', bn: 'বয়স্ক ও বিধবা ভাতা' }, body: { en: 'A small monthly allowance for those with no one to look after them.', bn: 'দেখাশোনার কেউ নেই এমন মানুষদের জন্য মাসিক ভাতা।' } },
    ],
    impact: [
      { value: '৩২০+', label: { en: 'families reached', bn: 'পরিবার সহায়তা পেয়েছে' } },
      { value: '৪৫', label: { en: 'students on scholarship', bn: 'শিক্ষার্থী বৃত্তি পেয়েছে' } },
      { value: '৬০+', label: { en: 'bags of blood donated', bn: 'ব্যাগ রক্ত দান' } },
      { value: '৭', label: { en: 'years of service', bn: 'বছরের পথচলা' } },
    ],
    stories: [
      { date: '2026-12-02', tag: { en: 'Winter relief', bn: 'শীতবস্ত্র' }, title: { en: '60 blankets before the first cold wave', bn: 'প্রথম শৈত্যপ্রবাহের আগেই ৬০টি কম্বল' }, body: { en: 'Volunteers went door to door in the south para so that no elderly person spent the night without a blanket.', bn: 'দক্ষিণ পাড়ার প্রতিটি বাড়িতে গিয়ে স্বেচ্ছাসেবকরা কম্বল পৌঁছে দিয়েছেন, যাতে কোনো বয়স্ক মানুষ কম্বল ছাড়া রাত না কাটান।' } },
      { date: '2026-11-18', tag: { en: 'Medical', bn: 'চিকিৎসা' }, title: { en: 'Rahim Uddin is walking again', bn: 'রহিম উদ্দিন আবার হাঁটছেন' }, body: { en: 'The Zakat fund covered his leg surgery in Cumilla Medical College. He is back at his shop.', bn: 'যাকাত তহবিল থেকে কুমিল্লা মেডিকেল কলেজে তাঁর পায়ের অপারেশনের খরচ দেওয়া হয়েছে। তিনি এখন আবার দোকানে বসছেন।' } },
      { date: '2026-10-05', tag: { en: 'Education', bn: 'শিক্ষা' }, title: { en: 'Five SSC candidates get scholarships', bn: 'পাঁচজন এসএসসি পরীক্ষার্থী পেল বৃত্তি' }, body: { en: 'Each received ৳2,000 for exam fees and guide books.', bn: 'প্রত্যেকে পরীক্ষার ফি ও বইয়ের জন্য ২,০০০ টাকা করে পেয়েছে।' } },
      { date: '2026-07-02', tag: { en: 'Flood', bn: 'বন্যা' }, title: { en: 'Food for 80 families in the July flood', bn: 'জুলাইয়ের বন্যায় ৮০ পরিবারে খাদ্যসামগ্রী' }, body: { en: 'Rice, lentils and oil, paid for by members abroad within three days.', bn: 'চাল, ডাল ও তেল। প্রবাসী সদস্যরা মাত্র তিন দিনে পুরো টাকা পাঠিয়েছেন।' } },
    ],
    committee: [
      { name: 'মেহেদী হাসান শামীম', role: { en: 'President', bn: 'সভাপতি' } },
      { name: 'আব্দুল মোতালিব', role: { en: 'Treasurer', bn: 'কোষাধ্যক্ষ' } },
      { name: 'মো. ইউসুফ', role: { en: 'General Secretary', bn: 'সাধারণ সম্পাদক' } },
      { name: 'নাসিমা আক্তার', role: { en: 'Women’s Affairs', bn: 'মহিলা বিষয়ক সম্পাদক' } },
    ],
    faqs: [
      { q: { en: 'What is the difference between a permanent member and a supporter?', bn: 'স্থায়ী সদস্য আর শুভাকাঙ্ক্ষীর মধ্যে পার্থক্য কী?' }, a: { en: 'Permanent members pay a fixed amount every month and can vote in the general meeting. Supporters, members or not, give whatever they can, whenever they can.', bn: 'স্থায়ী সদস্যরা প্রতি মাসে নির্দিষ্ট পরিমাণ চাঁদা দেন এবং সাধারণ সভায় ভোট দিতে পারেন। শুভাকাঙ্ক্ষীরা, সদস্য হোন বা না হোন, যখন যতটুকু পারেন দেন।' } },
      { q: { en: 'How do I know where my money went?', bn: 'আমার টাকা কোথায় খরচ হলো, কীভাবে জানব?' }, a: { en: 'Every expense is listed on the Finances page with its receipt. Anyone can see it, member or not.', bn: '“আয়-ব্যয়” পাতায় প্রতিটি খরচ রসিদসহ দেওয়া আছে। সদস্য না হলেও যে কেউ দেখতে পারেন।' } },
      { q: { en: 'Can I give from abroad?', bn: 'প্রবাস থেকে কি টাকা পাঠানো যায়?' }, a: { en: 'Yes. Send to our bank account or bKash and tell us the transaction ID, so we can record it in your name.', bn: 'হ্যাঁ। আমাদের ব্যাংক অ্যাকাউন্ট বা বিকাশে পাঠিয়ে ট্রানজেকশন আইডি জানান, আমরা আপনার নামে জমা করে নেব।' } },
      { q: { en: 'Who decides how the money is spent?', bn: 'টাকা কীভাবে খরচ হবে, কে ঠিক করে?' }, a: { en: 'The committee decides in the monthly meeting, and large spending is approved by the members.', bn: 'মাসিক সভায় কমিটি সিদ্ধান্ত নেয়, আর বড় খরচ সদস্যদের অনুমোদনে হয়।' } },
    ],
  },
})

const NAMES = [
  'আব্দুল করিম', 'রহিমা বেগম', 'মিজানুর রহমান', 'নাসিমা আক্তার', 'শফিকুল ইসলাম',
  'ফারহানা ইয়াসমিন', 'জাহাঙ্গীর আলম', 'তাসলিমা খাতুন', 'রফিকুল হাসান', 'সুমাইয়া রহমান',
  'কামাল হোসেন', 'আয়েশা সিদ্দিকা', 'মনিরুল হক', 'শিরিন সুলতানা', 'হাবিবুর রহমান',
  'নুসরাত জাহান', 'আনোয়ার হোসেন', 'সালমা বেগম', 'সোহেল রানা', 'মাহমুদা খানম',
  'দেলোয়ার হোসেন', 'রুকসানা পারভীন', 'ইমরান কবির', 'তাহমিনা আক্তার',
]
const VILLAGES = ['গুনাইঘর উত্তর', 'গুনাইঘর দক্ষিণ', 'দেবিদ্বার', 'বড়শালঘর']
const BLOOD = ['A+', 'B+', 'O+', 'AB+', 'A-', 'O-', 'B-']

/** Every fourth person is a supporter who gives occasionally instead of monthly. */
export const isSupporterIdx = (i: number) => i % 4 === 3

export const seedMembers = (): Member[] => [
  ...NAMES.map((name, i): Member => ({
    id: `m${i + 1}`,
    memberNo: `GCF-${String(i + 1).padStart(3, '0')}`,
    name,
    phone: `01${7 + (i % 3)}00-${String(100000 + i * 731).slice(0, 6)}`,
    village: VILLAGES[i % VILLAGES.length],
    bloodGroup: BLOOD[i % BLOOD.length],
    type: isSupporterIdx(i) ? 'supporter' : 'permanent',
    joinedAt: `20${19 + (i % 6)}-0${(i % 9) + 1}-15`,
    status: i === 22 ? 'inactive' : 'active',
  })),
  { id: 'm25', memberNo: '', name: 'জসিম উদ্দিন', phone: '01800-555123', village: 'গুনাইঘর উত্তর', bloodGroup: 'B+', type: 'permanent', joinedAt: '2026-12-09', status: 'pending' },
  { id: 'm26', memberNo: '', name: 'রেহানা পারভীন', phone: '01900-555321', village: 'দেবিদ্বার', bloodGroup: 'O+', type: 'permanent', joinedAt: '2026-12-11', status: 'pending' },
]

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
    if (m.type !== 'permanent' || m.status !== 'active') return
    // Last year's last two months: most paid, a few still owed (arrears carry into this year).
    for (const month of [11, 12]) {
      const id = `d-${m.id}-${CURRENT_YEAR - 1}-${month}`
      const owed = idx % 5 === 2
      dues.push({ id, memberId: m.id, year: CURRENT_YEAR - 1, month, amount: monthlyDue, status: owed ? 'due' : 'paid' })
      if (!owed)
        payments.push({ id: `p-${m.id}-${CURRENT_YEAR - 1}-${month}`, memberId: m.id, dueIds: [id], amount: monthlyDue, method: 'cash', txnRef: '', status: 'approved', fund: 'general', paidAt: `${CURRENT_YEAR - 1}-${month}-10`, recordedBy: 'কোষাধ্যক্ষ' })
    }
    for (let month = 1; month <= CURRENT_MONTH; month++) {
      const id = `d-${m.id}-${CURRENT_YEAR}-${month}`
      const amount = monthlyDue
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
          recordedBy: 'কোষাধ্যক্ষ',
        })
      }
    }
  })
  // Two member-submitted payments waiting for approval
  const pendingFor = [members[5], members[13]] // both permanent members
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
  { id: 'e1', title: '৬০ পরিবারের জন্য শীতের কম্বল', date: '2026-12-02', description: 'কুমিল্লা পাইকারি বাজার থেকে কেনা', amount: 2100000, category: 'ত্রাণ', fund: 'general', receiptName: 'blankets-invoice.pdf', createdBy: 'কোষাধ্যক্ষ' },
  { id: 'e2', title: 'চিকিৎসা সহায়তা: রহিম উদ্দিনের অপারেশন', date: '2026-11-18', description: 'নভেম্বরের সভায় অনুমোদিত', amount: 800000, category: 'চিকিৎসা', fund: 'zakat', receiptName: 'hospital-bill.pdf', createdBy: 'কোষাধ্যক্ষ' },
  { id: 'e3', title: 'বৃত্তি: ৫ জন এসএসসি পরীক্ষার্থী', date: '2026-10-05', description: 'প্রত্যেকে ২,০০০ টাকা', amount: 1000000, category: 'শিক্ষা', fund: 'general', receiptName: 'scholarship-list.pdf', createdBy: 'সাধারণ সম্পাদক' },
  { id: 'e4', title: 'দক্ষিণ পাড়ার নলকূপ মেরামত', date: '2026-08-21', description: 'নতুন পাম্প হেড ও পাইপ', amount: 650000, category: 'গ্রাম উন্নয়ন', fund: 'general', receiptName: 'tubewell.pdf', createdBy: 'কোষাধ্যক্ষ' },
  { id: 'e5', title: 'বন্যার্তদের খাদ্যসামগ্রী', date: '2026-07-02', description: '৮০ পরিবারের জন্য চাল, ডাল, তেল', amount: 3600000, category: 'ত্রাণ', fund: 'relief', receiptName: 'relief-packs.pdf', createdBy: 'কোষাধ্যক্ষ' },
  { id: 'e6', title: 'ইফতার মাহফিল', date: '2026-03-14', description: '২৫০ জনের সম্মিলিত ইফতার', amount: 1200000, category: 'অনুষ্ঠান', fund: 'general', receiptName: 'iftar.pdf', createdBy: 'সাধারণ সম্পাদক' },
  { id: 'e7', title: 'অফিস ভাড়া, জানুয়ারি–জুন', date: '2026-01-10', description: '', amount: 600000, category: 'পরিচালনা', fund: 'general', createdBy: 'কোষাধ্যক্ষ' },
]

export const seedDonations = (): Donation[] => [
  { id: 'dn1', donorName: 'প্রবাসী সদস্যবৃন্দ, সৌদি আরব', amount: 5000000, campaignId: 'c1', fund: 'relief', method: 'bank', date: '2026-06-28', anonymous: false },
  { id: 'dn2', donorName: 'নাম প্রকাশে অনিচ্ছুক', amount: 1000000, fund: 'zakat', method: 'bkash', date: '2026-04-02', anonymous: true },
  { id: 'dn3', donorName: 'গুনাইঘর বাজার ব্যবসায়ী সমিতি', amount: 2500000, campaignId: 'c2', fund: 'general', method: 'bank', date: '2026-11-20', anonymous: false },
  { id: 'dn4', donorName: 'নাজমুল হুদা', amount: 300000, campaignId: 'c2', fund: 'general', method: 'nagad', date: '2026-12-08', anonymous: false },
  { id: 'dn5', donorName: 'নাসিমা আক্তার', memberId: 'm4', amount: 500000, campaignId: 'c2', fund: 'general', method: 'bkash', date: '2026-12-05', anonymous: false },
  { id: 'dn6', donorName: 'জাহাঙ্গীর আলম', memberId: 'm7', amount: 200000, fund: 'general', method: 'cash', date: '2026-11-02', anonymous: false },
  { id: 'dn7', donorName: 'শিরিন সুলতানা', memberId: 'm14', amount: 1000000, fund: 'zakat', method: 'bkash', date: '2026-03-28', anonymous: false },
  { id: 'dn8', donorName: 'নুসরাত জাহান', memberId: 'm16', amount: 150000, fund: 'general', method: 'nagad', date: '2026-09-15', anonymous: false },
  { id: 'dn9', donorName: 'আব্দুল করিম', memberId: 'm1', amount: 1000000, campaignId: 'c1', fund: 'relief', method: 'cash', date: '2026-07-01', anonymous: false, pledgeId: 'pl4' },
  { id: 'dn10', donorName: 'ডা. সেলিনা পারভীন', amount: 400000, campaignId: 'c2', fund: 'general', method: 'bkash', date: '2026-12-03', anonymous: false, pledgeId: 'pl2' },
]

export const seedPledges = (): Pledge[] => [
  { id: 'pl1', donorName: 'কামাল হোসেন', memberId: 'm11', amount: 50000, paid: 0, campaignId: 'c2', fund: 'general', dueDate: '2026-12-20', createdAt: '2026-12-06', status: 'pending', note: 'মাসিক সভায় ঘোষণা' },
  { id: 'pl2', donorName: 'ডা. সেলিনা পারভীন', phone: '01700-777888', amount: 1000000, paid: 400000, campaignId: 'c2', fund: 'general', dueDate: '2026-12-31', createdAt: '2026-11-25', status: 'partial' },
  { id: 'pl3', donorName: 'মনিরুল হক', memberId: 'm13', amount: 200000, paid: 0, fund: 'general', dueDate: '2026-12-15', createdAt: '2026-12-01', status: 'pending' },
  { id: 'pl4', donorName: 'আব্দুল করিম', memberId: 'm1', amount: 1000000, paid: 1000000, campaignId: 'c1', fund: 'relief', dueDate: '2026-07-05', createdAt: '2026-06-25', status: 'paid' },
]

export const seedNotices = (): Notice[] => [
  { id: 'n1', title: '২০ ডিসেম্বর কম্বল বিতরণ', body: 'সকাল ৯টায় প্রাথমিক বিদ্যালয় মাঠে বিতরণ শুরু হবে। টোকেন কার্ড সঙ্গে আনবেন।', date: '2026-12-10', pinned: true },
  { id: 'n2', title: 'মাসিক সভা: শুক্রবার জুমার নামাজের পর', body: 'আলোচ্য বিষয়: শীতবস্ত্র বিতরণ, বৃত্তির আবেদন, ২০২৭ সালের বাজেট।', date: '2026-12-06', pinned: false },
  { id: 'n3', title: 'ডিসেম্বর মাসের চাঁদা দেওয়া শুরু', body: '১৫ তারিখের মধ্যে বিকাশে বা কোষাধ্যক্ষের কাছে নগদে পরিশোধ করুন।', date: '2026-12-01', pinned: false },
]

export const seedCampaigns = (): Campaign[] => [
  { id: 'c1', title: 'বন্যা ত্রাণ ২০২৬', description: 'জুলাইয়ের বন্যায় ক্ষতিগ্রস্ত পরিবারের জন্য খাবার ও বিশুদ্ধ পানি।', goal: 8000000, raised: 7400000, endsAt: '2026-08-31', fund: 'relief' },
  { id: 'c2', title: '১০০ পরিবারের জন্য শীতের কম্বল', description: 'একটি কম্বলের দাম ৭০০ টাকা। প্রতিটি অসহায় পরিবারের কাছে পৌঁছাতে পাশে থাকুন।', goal: 7000000, raised: 4700000, endsAt: '2026-12-31', fund: 'relief' },
]

export const seedFunds = (): Fund[] => [
  { id: 'general', name: 'সাধারণ তহবিল', balance: 0 },
  { id: 'zakat', name: 'যাকাত তহবিল', balance: 0 },
  { id: 'relief', name: 'ত্রাণ তহবিল', balance: 0 },
]

export const seedTeam = (): TeamMember[] => [
  { id: 't1', name: 'মেহেদী হাসান শামীম', phone: '01700-000001', email: 'owner@example.org', role: 'owner', status: 'active', lastLoginAt: '2026-12-12' },
  { id: 't2', name: 'আব্দুল মোতালিব', phone: '01700-000002', email: 'treasurer@example.org', role: 'treasurer', status: 'active', lastLoginAt: '2026-12-10' },
  { id: 't3', name: 'মো. ইউসুফ', phone: '01700-000003', role: 'admin', status: 'active', lastLoginAt: '2026-11-28' },
  { id: 't4', name: 'নাসিমা আক্তার', phone: '01700-000004', role: 'treasurer', status: 'invited', invitedAt: '2026-12-11', inviteToken: 'demo-invite' },
]
