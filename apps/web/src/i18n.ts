import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const en = {
  nav: {
    home: 'Home', contributions: 'Contributions', transparency: 'Finances', donate: 'Donate', contact: 'Contact',
    login: 'Sign in', logout: 'Sign out', dashboard: 'Dashboard', members: 'Members', dues: 'Dues',
    approvals: 'Approvals', expenses: 'Expenses', reports: 'Reports', notices: 'Notices', settings: 'Settings',
    myDues: 'My dues', myCard: 'Member card', viewSite: 'View public site', more: 'More',
  },
  common: {
    loading: 'Loading…', save: 'Save', saved: 'Saved', cancel: 'Cancel', add: 'Add', submit: 'Submit',
    close: 'Close', search: 'Search', all: 'All', paid: 'Paid', due: 'Due', waived: 'Waived', submitted: 'Waiting',
    approved: 'Approved', rejected: 'Rejected', approve: 'Approve', reject: 'Reject', year: 'Year', month: 'Month',
    amount: 'Amount', date: 'Date', name: 'Name', phone: 'Phone', method: 'Method', status: 'Status',
    copy: 'Copy', copied: 'Copied', none: 'Nothing here yet', demo: 'Prototype with sample data',
    resetDemo: 'Reset sample data', error: 'Something went wrong', retry: 'Try again', fund: 'Fund',
    receipt: 'Receipt', category: 'Category', description: 'Description', title: 'Title', next: 'Next', back: 'Back',
  },
  home: {
    donateCta: 'Donate now', seeFinances: 'See where the money goes', collected: 'Collected this year',
    spent: 'Spent this year', balance: 'Balance', members: 'Members', notices: 'Notices', campaigns: 'Active campaigns',
    raisedOf: '{{raised}} raised of {{goal}}', contact: 'Get in touch', hours: 'Office hours',
  },
  contributions: {
    title: 'Monthly contributions', subtitle: 'Who has paid and who still owes for the selected month.',
    paidCount: '{{paid}} of {{total}} members paid', search: 'Search a name',
  },
  transparency: {
    title: 'Financial summary', subtitle: 'Every Taka in and out, with receipts.', income: 'Income',
    expenseList: 'Expenses', funds: 'Funds', viewReceipt: 'View receipt',
  },
  donate: {
    title: 'Support our work', subtitle: 'Send to any account below, then tell us so we can thank you and issue a receipt.',
    howTo: 'How to donate', tellUs: 'Tell us about your donation', yourName: 'Your name', anonymous: 'Give anonymously',
    campaign: 'Campaign', general: 'General fund', txn: 'Transaction ID', thanks: 'Thank you! Your donation was recorded.',
  },
  login: {
    title: 'Sign in', subtitle: 'In this prototype, pick a role to see what each person sees.',
    phoneOrEmail: 'Phone or email', password: 'Password', asRole: 'Continue as', forgot: 'Forgot password?',
    roles: { admin: 'Admin', treasurer: 'Treasurer', member: 'Member' },
    roleHelp: {
      admin: 'Everything: members, money, settings',
      treasurer: 'Record and approve payments, add expenses',
      member: 'Own dues, receipts and member card',
    },
  },
  dash: {
    hello: 'Hello, {{name}}', overview: 'Here is how {{year}} is going.', pending: 'Waiting for approval',
    outstanding: 'Most outstanding', monthly: 'Money in and out by month', in: 'In', out: 'Out',
    recordPayment: 'Record payment', addExpense: 'Add expense', addMember: 'Add member', postNotice: 'Post notice',
    paymentRate: 'Members fully paid', noPending: 'No payments waiting.',
  },
  members: {
    title: 'Members', add: 'Add member', village: 'Village', blood: 'Blood group', category: 'Category',
    joined: 'Joined', general: 'General', life: 'Life member', student: 'Student', active: 'Active', inactive: 'Inactive',
    added: 'Member added', count: '{{n}} members',
  },
  duesPage: {
    title: 'Dues', subtitle: 'Tap a cell to record a payment.', record: 'Record payment for {{name}}',
    months: 'Months', total: 'Total', txnHelp: 'Required for bKash and Nagad', recorded: 'Payment recorded',
  },
  approvals: { title: 'Approvals', subtitle: 'Payments members reported. Check the transaction, then approve.', txn: 'TrxID' },
  expensesPage: {
    title: 'Expenses', add: 'Add expense', file: 'Receipt (PDF or photo)', added: 'Expense added', total: 'Total spent',
  },
  reports: {
    title: 'Reports', top: 'Top contributors', owing: 'Highest dues', export: 'Export CSV', donations: 'Donations',
  },
  noticesPage: { title: 'Notices', add: 'Post notice', body: 'Message', pin: 'Pin to top', posted: 'Notice posted' },
  settings: {
    title: 'Community settings', branding: 'Branding', nameEn: 'Name (English)', nameBn: 'Name (Bangla)',
    tagline: 'Tagline', brand: 'Main colour', accent: 'Accent colour', logoText: 'Logo letters', modules: 'Modules',
    modulesHelp: 'Turn off what your community does not need. Menus and pages update instantly.',
    language: 'Default language', dues: 'Monthly due (৳)', visibility: 'Who can see',
    contributionsVis: 'Contribution list', financesVis: 'Financial summary', public: 'Everyone', membersOnly: 'Members only',
    payments: 'Payment methods',
    moduleNames: {
      members: 'Members', dues: 'Monthly dues', donations: 'Donations', expenses: 'Expenses', reports: 'Reports',
      notices: 'Notice board', campaigns: 'Fundraising campaigns', funds: 'Separate funds',
    },
  },
  portal: {
    title: 'My dues', owe: 'You owe', allClear: 'You are all paid up. Thank you!', payNow: 'I have paid',
    history: 'Payment history', card: 'Member card', memberNo: 'Member no.', since: 'Member since',
    reported: 'Thanks! The treasurer will confirm your payment soon.', choose: 'Which months?',
    downloadReceipt: 'Receipt',
  },
  platform: {
    hero: 'Run your community’s money and members in one place',
    heroSub: 'Dues, donations, expenses and reports, open for everyone to see. Free for small communities, in Bangla and English.',
    start: 'Start your community', demo: 'Open the demo community',
    f1: 'Transparent finances', f1d: 'Members and donors see every Taka in and out, with receipts.',
    f2: 'Dues on autopilot', f2d: 'Monthly dues, reminders and bKash or cash payments approved by your treasurer.',
    f3: 'Make it yours', f3d: 'Your name, colours, language and only the modules you need.',
    wizard: 'Set up your community', step: 'Step {{n}} of {{total}}', basics: 'Basics', look: 'Look',
    modules: 'Modules', duesStep: 'Dues', payStep: 'Payments', done: 'Create community', created: 'Your community is ready',
  },
}

type Dict = typeof en

const bn: Dict = {
  nav: {
    home: 'হোম', contributions: 'চাঁদা', transparency: 'আর্থিক হিসাব', donate: 'অর্থদান', contact: 'যোগাযোগ',
    login: 'লগইন', logout: 'লগআউট', dashboard: 'ড্যাশবোর্ড', members: 'সদস্য', dues: 'বকেয়া',
    approvals: 'অনুমোদন', expenses: 'খরচ', reports: 'রিপোর্ট', notices: 'নোটিশ', settings: 'সেটিংস',
    myDues: 'আমার চাঁদা', myCard: 'সদস্য কার্ড', viewSite: 'পাবলিক সাইট দেখুন', more: 'আরও',
  },
  common: {
    loading: 'লোড হচ্ছে…', save: 'সংরক্ষণ', saved: 'সংরক্ষিত', cancel: 'বাতিল', add: 'যোগ করুন', submit: 'জমা দিন',
    close: 'বন্ধ', search: 'খুঁজুন', all: 'সব', paid: 'পরিশোধিত', due: 'বকেয়া', waived: 'মওকুফ', submitted: 'অপেক্ষমাণ',
    approved: 'অনুমোদিত', rejected: 'বাতিল', approve: 'অনুমোদন', reject: 'বাতিল', year: 'বছর', month: 'মাস',
    amount: 'পরিমাণ', date: 'তারিখ', name: 'নাম', phone: 'ফোন', method: 'মাধ্যম', status: 'অবস্থা',
    copy: 'কপি', copied: 'কপি হয়েছে', none: 'এখনও কিছু নেই', demo: 'নমুনা তথ্যসহ প্রোটোটাইপ',
    resetDemo: 'নমুনা তথ্য রিসেট', error: 'কিছু একটা ভুল হয়েছে', retry: 'আবার চেষ্টা', fund: 'তহবিল',
    receipt: 'রসিদ', category: 'খাত', description: 'বিবরণ', title: 'শিরোনাম', next: 'পরবর্তী', back: 'পেছনে',
  },
  home: {
    donateCta: 'এখনই দান করুন', seeFinances: 'টাকা কোথায় যায় দেখুন', collected: 'এ বছর সংগ্রহ',
    spent: 'এ বছর খরচ', balance: 'স্থিতি', members: 'সদস্য', notices: 'নোটিশ', campaigns: 'চলমান উদ্যোগ',
    raisedOf: '{{goal}} এর মধ্যে {{raised}} সংগৃহীত', contact: 'যোগাযোগ করুন', hours: 'অফিস সময়',
  },
  contributions: {
    title: 'মাসিক চাঁদা', subtitle: 'নির্বাচিত মাসে কে পরিশোধ করেছেন আর কার বকেয়া আছে।',
    paidCount: '{{total}} জনের মধ্যে {{paid}} জন পরিশোধ করেছেন', search: 'নাম খুঁজুন',
  },
  transparency: {
    title: 'আর্থিক সারসংক্ষেপ', subtitle: 'প্রতিটি টাকার আয়-ব্যয়, রসিদসহ।', income: 'আয়',
    expenseList: 'খরচের তালিকা', funds: 'তহবিল', viewReceipt: 'রসিদ দেখুন',
  },
  donate: {
    title: 'আমাদের পাশে থাকুন', subtitle: 'নিচের যেকোনো অ্যাকাউন্টে পাঠান, তারপর আমাদের জানান যাতে আমরা রসিদ দিতে পারি।',
    howTo: 'কীভাবে দান করবেন', tellUs: 'আপনার দানের তথ্য দিন', yourName: 'আপনার নাম', anonymous: 'নাম প্রকাশ করবেন না',
    campaign: 'উদ্যোগ', general: 'সাধারণ তহবিল', txn: 'ট্রানজেকশন আইডি', thanks: 'ধন্যবাদ! আপনার দান রেকর্ড করা হয়েছে।',
  },
  login: {
    title: 'লগইন', subtitle: 'এই প্রোটোটাইপে একটি ভূমিকা বেছে নিয়ে দেখুন কে কী দেখেন।',
    phoneOrEmail: 'ফোন বা ইমেইল', password: 'পাসওয়ার্ড', asRole: 'যে হিসেবে প্রবেশ করবেন', forgot: 'পাসওয়ার্ড ভুলে গেছেন?',
    roles: { admin: 'অ্যাডমিন', treasurer: 'কোষাধ্যক্ষ', member: 'সদস্য' },
    roleHelp: {
      admin: 'সবকিছু: সদস্য, হিসাব, সেটিংস',
      treasurer: 'পেমেন্ট রেকর্ড ও অনুমোদন, খরচ যোগ',
      member: 'নিজের চাঁদা, রসিদ ও সদস্য কার্ড',
    },
  },
  dash: {
    hello: 'স্বাগতম, {{name}}', overview: '{{year}} সালের অবস্থা।', pending: 'অনুমোদনের অপেক্ষায়',
    outstanding: 'সর্বোচ্চ বকেয়া', monthly: 'মাসভিত্তিক আয় ও ব্যয়', in: 'আয়', out: 'ব্যয়',
    recordPayment: 'পেমেন্ট রেকর্ড', addExpense: 'খরচ যোগ', addMember: 'সদস্য যোগ', postNotice: 'নোটিশ দিন',
    paymentRate: 'সম্পূর্ণ পরিশোধকারী সদস্য', noPending: 'কোনো পেমেন্ট অপেক্ষায় নেই।',
  },
  members: {
    title: 'সদস্য', add: 'সদস্য যোগ করুন', village: 'গ্রাম', blood: 'রক্তের গ্রুপ', category: 'ধরন',
    joined: 'যোগদান', general: 'সাধারণ', life: 'আজীবন সদস্য', student: 'ছাত্র', active: 'সক্রিয়', inactive: 'নিষ্ক্রিয়',
    added: 'সদস্য যোগ হয়েছে', count: '{{n}} জন সদস্য',
  },
  duesPage: {
    title: 'বকেয়া', subtitle: 'পেমেন্ট রেকর্ড করতে ঘরে চাপ দিন।', record: '{{name}} এর পেমেন্ট রেকর্ড',
    months: 'মাস', total: 'মোট', txnHelp: 'বিকাশ ও নগদের জন্য আবশ্যক', recorded: 'পেমেন্ট রেকর্ড হয়েছে',
  },
  approvals: { title: 'অনুমোদন', subtitle: 'সদস্যদের জানানো পেমেন্ট। ট্রানজেকশন যাচাই করে অনুমোদন দিন।', txn: 'TrxID' },
  expensesPage: {
    title: 'খরচ', add: 'খরচ যোগ করুন', file: 'রসিদ (PDF বা ছবি)', added: 'খরচ যোগ হয়েছে', total: 'মোট খরচ',
  },
  reports: {
    title: 'রিপোর্ট', top: 'শীর্ষ অবদানকারী', owing: 'সর্বোচ্চ বকেয়া', export: 'CSV ডাউনলোড', donations: 'অনুদান',
  },
  noticesPage: { title: 'নোটিশ', add: 'নোটিশ দিন', body: 'বার্তা', pin: 'উপরে পিন করুন', posted: 'নোটিশ প্রকাশিত' },
  settings: {
    title: 'কমিউনিটি সেটিংস', branding: 'ব্র্যান্ডিং', nameEn: 'নাম (ইংরেজি)', nameBn: 'নাম (বাংলা)',
    tagline: 'স্লোগান', brand: 'প্রধান রং', accent: 'সহায়ক রং', logoText: 'লোগোর অক্ষর', modules: 'মডিউল',
    modulesHelp: 'আপনার কমিউনিটির যা দরকার নেই তা বন্ধ করুন। মেনু ও পেজ সাথে সাথে বদলে যাবে।',
    language: 'ডিফল্ট ভাষা', dues: 'মাসিক চাঁদা (৳)', visibility: 'কে দেখতে পাবে',
    contributionsVis: 'চাঁদার তালিকা', financesVis: 'আর্থিক সারসংক্ষেপ', public: 'সবাই', membersOnly: 'শুধু সদস্য',
    payments: 'পেমেন্ট মাধ্যম',
    moduleNames: {
      members: 'সদস্য', dues: 'মাসিক চাঁদা', donations: 'অনুদান', expenses: 'খরচ', reports: 'রিপোর্ট',
      notices: 'নোটিশ বোর্ড', campaigns: 'তহবিল সংগ্রহ উদ্যোগ', funds: 'আলাদা তহবিল',
    },
  },
  portal: {
    title: 'আমার চাঁদা', owe: 'আপনার বকেয়া', allClear: 'আপনার কোনো বকেয়া নেই। ধন্যবাদ!', payNow: 'আমি পরিশোধ করেছি',
    history: 'পেমেন্টের ইতিহাস', card: 'সদস্য কার্ড', memberNo: 'সদস্য নং', since: 'সদস্য যখন থেকে',
    reported: 'ধন্যবাদ! কোষাধ্যক্ষ শীঘ্রই আপনার পেমেন্ট নিশ্চিত করবেন।', choose: 'কোন মাসগুলো?',
    downloadReceipt: 'রসিদ',
  },
  platform: {
    hero: 'আপনার কমিউনিটির সদস্য ও হিসাব এক জায়গায়',
    heroSub: 'চাঁদা, অনুদান, খরচ ও রিপোর্ট, সবার জন্য স্বচ্ছ। ছোট কমিউনিটির জন্য বিনামূল্যে, বাংলা ও ইংরেজিতে।',
    start: 'আপনার কমিউনিটি শুরু করুন', demo: 'ডেমো কমিউনিটি দেখুন',
    f1: 'স্বচ্ছ হিসাব', f1d: 'সদস্য ও দাতারা রসিদসহ প্রতিটি টাকার হিসাব দেখতে পান।',
    f2: 'সহজ চাঁদা আদায়', f2d: 'মাসিক চাঁদা, রিমাইন্ডার আর বিকাশ বা নগদে পেমেন্ট, কোষাধ্যক্ষের অনুমোদনসহ।',
    f3: 'নিজের মতো সাজান', f3d: 'আপনার নাম, রং, ভাষা আর শুধু যে মডিউলগুলো দরকার।',
    wizard: 'আপনার কমিউনিটি সেট আপ করুন', step: 'ধাপ {{n}} / {{total}}', basics: 'মূল তথ্য', look: 'চেহারা',
    modules: 'মডিউল', duesStep: 'চাঁদা', payStep: 'পেমেন্ট', done: 'কমিউনিটি তৈরি করুন', created: 'আপনার কমিউনিটি প্রস্তুত',
  },
}

const saved = typeof window !== 'undefined' ? window.localStorage.getItem('communityhub-lang') : null

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, bn: { translation: bn } },
  lng: saved ?? 'bn',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

const applyLang = (lng: string) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng
}
applyLang(i18n.language)
i18n.on('languageChanged', (lng) => {
  applyLang(lng)
  if (typeof window !== 'undefined') window.localStorage.setItem('communityhub-lang', lng)
})

export default i18n
