import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const en = {
  nav: {
    home: 'Home', about: 'About us', work: 'Our work', contributions: 'Contributions', transparency: 'Accounts',
    donate: 'Donate', join: 'Become a member', contact: 'Contact', login: 'Log in', logout: 'Log out',
    dashboard: 'Dashboard', members: 'Members', dues: 'Monthly dues', approvals: 'Verify payments',
    oneTime: 'One-time gifts', expenses: 'Expenses', reports: 'Reports', notices: 'Notices', settings: 'Settings',
    team: 'Team and access', myDues: 'My dues', myCard: 'Member card', viewSite: 'View website', more: 'More',
  },
  common: {
    loading: 'Loading…', save: 'Save', saved: 'Saved', cancel: 'Cancel', add: 'Add', submit: 'Submit',
    close: 'Close', search: 'Search', all: 'All', paid: 'Paid', due: 'Due', waived: 'Waived', submitted: 'Checking',
    approved: 'Verified', rejected: 'Rejected', approve: 'Verify', reject: 'Reject', year: 'Year', month: 'Month',
    amount: 'Amount', date: 'Date', name: 'Name', phone: 'Phone', method: 'Paid by', status: 'Status',
    copy: 'Copy', copied: 'Copied', none: 'Nothing here yet', demo: 'Prototype with sample data',
    resetDemo: 'Reset sample data', error: 'Something went wrong', retry: 'Try again', fund: 'Fund',
    receipt: 'Receipt', category: 'Category', description: 'Details', title: 'Title', next: 'Next', back: 'Back',
    taka: 'Taka', optional: 'optional', perMonth: '/ month', seeAll: 'See all', anonymous: 'Anonymous',
  },
  home: {
    becomeMember: 'Become a permanent member', giveOnce: 'Give once', seeAccounts: 'See our accounts',
    chapterAbout: 'Who we are', chapterWork: 'What we do', chapterHow: 'How your money works',
    chapterImpact: 'This year so far', chapterStories: 'Recent work', chapterCampaigns: 'Running appeals',
    chapterJoin: 'Two ways to stand with us', chapterNotices: 'Notices', chapterTeam: 'The committee',
    chapterFaq: 'Questions people ask', since: 'Serving since {{year}}',
    how1: 'We collect', how1d: 'Monthly dues from permanent members and gifts from supporters, by bKash, bank or cash.',
    how2: 'We decide together', how2d: 'Every request is discussed in the monthly meeting. Large spending needs the members’ approval.',
    how3: 'We help', how3d: 'Volunteers deliver the help themselves: food, fees, medicine or repairs.',
    how4: 'We show the receipts', how4d: 'Every Taka in and out is published here, with receipts, for anyone to check.',
    collected: 'Collected', spent: 'Spent on people', balance: 'In hand', permanent: 'permanent members',
    supporters: 'supporters', contributors: 'one-time contributors this year',
    raisedOf: '{{raised}} of {{goal}}', daysLeft: 'Open until {{date}}', support: 'Support this',
    permanentTitle: 'Permanent member', permanentBody: 'Pay a fixed amount every month and keep the foundation steady.',
    permanentPoints: 'Fixed monthly amount|Vote in the general meeting|Digital member card|Your payment history online',
    supporterTitle: 'Supporter', supporterBody: 'Give any amount, whenever you can. Member or not, every gift is counted and shown.',
    supporterPoints: 'Any amount, any time|From home or abroad|Choose an appeal or the general fund|Give anonymously if you wish',
    anyAmount: 'Any amount', apply: 'Apply to join', ctaTitle: 'Every month, a little from many of us.',
    ctaBody: 'That is how a village takes care of its own. Join us today.', call: 'Call us', hours: 'Office hours',
  },
  contributions: {
    title: 'Contributions', subtitle: 'Monthly dues from permanent members and one-time gifts from everyone.',
    monthlyTab: 'Monthly dues', oneTimeTab: 'One-time gifts', pledgesTab: 'Promises', paidCount: '{{paid}} of {{total}} permanent members have paid',
    search: 'Search by name', member: 'Member', nonMember: 'Well-wisher', totalOneTime: 'One-time gifts this year',
  },
  transparency: {
    title: 'Income and spending', subtitle: 'Every Taka that came in and went out, with receipts.', income: 'Income',
    monthlyDues: 'Monthly dues', oneTime: 'One-time gifts', expenseList: 'How the money was spent', funds: 'Money in each fund',
    viewReceipt: 'Receipt',
  },
  donate: {
    title: 'Stand with us', subtitle: 'Become a permanent member, or give once whenever you can.',
    onceTab: 'Give once', joinTab: 'Become a permanent member', howTo: 'Where to send', tellUs: 'Tell us you sent it',
    yourName: 'Your name', anonymous: 'Do not show my name', campaign: 'What is it for?', general: 'General fund',
    txn: 'Transaction ID', thanks: 'Thank you. We will check and record your gift shortly.',
    joinIntro: 'Permanent members pay {{amount}} every month. Fill this in and the committee will call you.',
    village: 'Village or area', joinThanks: 'Thank you. Your application has been sent to the committee.',
    joinSubmit: 'Send application', payNow: 'I have sent it', payLater: 'I will give later', pledgeThanks: 'Thank you for your promise. We will remind you before the date.',
  },
  purpose: {
    label: 'What is this money for?', hint: 'General fund money can be used for any work. Zakat and relief money is spent only on that.', funds: 'Funds', appeals: 'Current appeals',
    spentFrom: 'Paid from which fund',
  },
  team: {
    title: 'Team and access', subtitle: 'People who can log in and manage this community. Each person has their own password.',
    invite: 'Invite someone', send: 'Create invite link', role: 'Their role', phoneHint: 'Used to send the link on WhatsApp, and to log in.', email: 'Email', emailHint: 'Lets them reset a forgotten password themselves, free.',
    roles: { owner: 'Owner', admin: 'Admin', treasurer: 'Treasurer', member: 'Member' },
    can: {
      owner: 'Created the community. Can do everything, and cannot be removed.',
      admin: 'Members, money, notices, settings, and inviting others.',
      treasurer: 'Records and verifies payments, adds expenses. No settings.',
    },
    whoCan: 'Who can do what', membersNote: 'Regular members do not need an invite. They log in with Google to see their own dues and member card.', resetFor: 'Password reset link for {{name}}', resetTitle: 'Password reset link', resetBody: 'Send this link to {{name}}. They open it and choose a new password themselves. You never see it.', waInvite: 'Assalamu alaikum {{name}}, you have been added to our community team on CommunityHub. Open this link to set your password: {{link}}', waReset: '{{name}}, open this link to set a new CommunityHub password: {{link}}', whatsapp: 'Send on WhatsApp ({{phone}})',
    waiting: 'Has not joined yet', invitedOn: 'Invited {{date}}', lastSeen: 'Last login {{date}}', roleFor: 'Role for {{name}}', roleChanged: 'Role changed',
    sentTitle: 'Invite link ready', sentBody: 'Send this link to {{name}}. They open it and choose their own password. You never see or set it.',
    copy: 'Copy', copied: 'Copied', linkNote: 'The link works only once and expires in 7 days. Sending it costs nothing.',
    resend: 'Make a new link', resent: 'New link made', showLink: 'Show invite link',
    remove: 'Remove {{name}}', removeTitle: 'Remove from team?', removeBody: '{{name}} will not be able to log in any more. Their past records stay.', removeConfirm: 'Remove', removed: 'Removed from team',
  },
  invite: {
    title: 'Welcome, {{name}}', resetTitle: 'Set a new password, {{name}}', resetSubtitle: 'Your admin sent you this link. Choose a new password for {{community}}.', subtitle: 'You have been invited to {{community}} as {{role}}. Choose a password to finish.',
    password: 'New password', confirm: 'Type it again', rule: 'At least 8 characters.', submit: 'Save password and log in',
    short: 'Use at least 8 characters.', mismatch: 'The two passwords do not match.',
    expired: 'This link no longer works', expiredHelp: 'It may have been used already or expired. Ask your admin for a new link.',
  },
  forgot: {
    title: 'Reset your password', phoneHelp: 'Enter the email saved on your account. We will email you a 6-digit code.', email: 'Email',
    noEmail: 'No email on your account? Ask your community admin. They can send you a reset link on WhatsApp.',
    send: 'Email me a code', codeHelp: 'If {{email}} is on the team, a code is on its way. Check spam too.', demoCode: 'Prototype: no email is sent. Use code 123456.',
    code: '6-digit code', newPassword: 'New password', save: 'Save new password', back: 'Back to login',
  },
  login: {
    title: 'Log in', google: 'Log in with Google', googleHelp: 'Members: use the Google account with your email.', or: 'or with phone or email and password', already: 'You are logged in as {{name}} ({{role}})', alreadyHelp: 'This browser remembers your login until you log out. Want to try another role?', switch: 'Log out and choose another role', subtitle: 'Members can use Google. Committee members use their phone number or email and password.', wrong: 'Wrong phone number or password.',
    phoneOrEmail: 'Phone number or email', password: 'Password', asRole: 'Or try a sample account (prototype)', forgot: 'Forgot your password?',
    roles: { owner: 'Owner', admin: 'Admin', treasurer: 'Treasurer', member: 'Member' },
    roleHelp: {
      admin: 'Everything: members, money and settings',
      treasurer: 'Record and verify payments, add expenses',
      member: 'Your own dues, receipts and member card',
    },
  },
  dash: {
    hello: 'Hello, {{name}}', overview: 'Where things stand in {{year}}.', pending: 'Payments to verify',
    outstanding: 'Most dues outstanding', monthly: 'Money in and out by month', in: 'In', out: 'Out',
    recordPayment: 'Record dues', recordGift: 'Record a gift', addExpense: 'Add expense', addMember: 'Add member',
    postNotice: 'Post notice', paymentRate: 'Permanent members fully paid', noPending: 'Nothing to verify.',
    applications: 'Membership applications',
  },
  members: {
    title: 'Members', add: 'Add member', village: 'Village', blood: 'Blood group', type: 'Member type',
    joined: 'Joined', permanent: 'Permanent', supporter: 'Supporter', active: 'Active', inactive: 'Inactive',
    pending: 'Applied', added: 'Member added', count: '{{n}} members', approveApp: 'Accept', applied: 'Applied on {{date}}',
    typeHelp: 'Permanent members pay every month. Supporters give occasionally and have no monthly dues.',
  },
  duesPage: {
    title: 'Monthly dues', subtitle: 'Permanent members only. Tap a red box to record a payment.',
    record: 'Record dues for {{name}}', total: 'Total', txnHelp: 'Needed for bKash, Nagad and bank',
    recorded: 'Payment recorded',
  },
  gifts: {
    title: 'One-time gifts', subtitle: 'Gifts from members and well-wishers, outside the monthly dues.',
    record: 'Record a gift', fromMember: 'From a member', fromOther: 'From someone else', pickMember: 'Choose member',
    recorded: 'Gift recorded', note: 'Note',
  },
  pledges: {
    title: 'Promises', subtitle: 'Money people have promised. It counts as income only when it is actually paid.',
    new: 'New promise', promised: 'Promised', paidSoFar: 'Paid', remaining: 'Still due', dueBy: 'By {{date}}',
    overdue: 'Overdue', receive: 'Receive money', cancel: 'Cancel', recorded: 'Promise recorded',
    received: 'Payment received', totalPending: 'Promised, not yet paid', dueDate: 'Will pay by',
    receiveTitle: 'Receive from {{name}}', campaignPledged: '{{amount}} more promised', receivedTab: 'Received gifts',
    status: { pending: 'Pending', partial: 'Partly paid', paid: 'Paid', cancelled: 'Cancelled' },
  },
  approvals: { title: 'Verify payments', subtitle: 'Members told us they paid. Check the transaction ID, then verify.', txn: 'TrxID' },
  expensesPage: {
    title: 'Expenses', add: 'Add expense', file: 'Receipt (PDF or photo)', added: 'Expense added', total: 'Total spent',
  },
  reports: { title: 'Reports', top: 'Most regular payers', owing: 'Most dues outstanding', export: 'Download CSV', donations: 'One-time gifts' },
  noticesPage: { title: 'Notices', add: 'Post notice', body: 'Message', pin: 'Keep at the top', posted: 'Notice posted' },
  settings: {
    title: 'Community settings', branding: 'Name and look', nameEn: 'Name in English', nameBn: 'Name in Bangla',
    tagline: 'Tagline', brand: 'Main colour', accent: 'Highlight colour', logo: 'Logo', logoUpload: 'Upload logo', logoChange: 'Change logo', logoRemove: 'Remove', logoHelp: 'PNG, JPG or SVG, up to 5 MB. A square image looks best.', logoError: 'Please choose an image file under 5 MB.', logoText: 'Short letters', logoTextHelp: 'Shown when there is no logo, and used in member numbers.', modules: 'Features',
    modulesHelp: 'Turn off what your community does not need. Menus and pages change straight away.',
    language: 'Default language', dues: 'Monthly amount for permanent members (৳)', visibility: 'Who can see',
    contributionsVis: 'Contribution list', financesVis: 'Income and spending', public: 'Everyone', membersOnly: 'Members only',
    payments: 'Payment accounts', homepage: 'Home page text', headline: 'Headline', intro: 'Short introduction',
    story: 'Our story',
    moduleNames: {
      members: 'Members', dues: 'Monthly dues', donations: 'One-time gifts', expenses: 'Expenses', reports: 'Reports',
      notices: 'Notice board', campaigns: 'Appeals', funds: 'Keep funds separate (zakat, relief)',
    },
  },
  portal: {
    title: 'My dues', owe: 'You owe', allClear: 'You are all paid up. Thank you!', payNow: 'I have paid',
    history: 'My payments', card: 'Member card', memberNo: 'Member no.', since: 'Member since',
    reported: 'Thank you. The treasurer will verify your payment soon.', choose: 'Which months?',
    downloadReceipt: 'Receipt', supporterNote: 'You are a supporter, so you have no monthly dues. You can give any time from the Donate page.',
  },
  platform: {
    hero: 'Run your community’s members and money in one place',
    heroSub: 'Monthly dues, one-time gifts, expenses and reports, open for everyone to see. Free for small communities, in Bangla and English.',
    start: 'Start your community', demo: 'See a demo community',
    f1: 'Open accounts', f1d: 'Members and donors see every Taka in and out, with receipts.',
    f2: 'Dues without chasing', f2d: 'Members pay by bKash or cash and tell you; your treasurer verifies in one tap.',
    f3: 'Made for your community', f3d: 'Your name, colours, language, story, and only the features you need.',
    wizard: 'Set up your community', step: 'Step {{n}} of {{total}}', basics: 'Basics', look: 'Look',
    modules: 'Features', duesStep: 'Dues', payStep: 'Payments', done: 'Create community', created: 'Your community is ready',
  },
}

type Dict = typeof en

const bn: Dict = {
  nav: {
    home: 'প্রথম পাতা', about: 'আমাদের কথা', work: 'আমাদের কাজ', contributions: 'চাঁদা ও অনুদান', transparency: 'আয়-ব্যয়',
    donate: 'দান করুন', join: 'সদস্য হোন', contact: 'যোগাযোগ', login: 'লগইন', logout: 'লগআউট',
    dashboard: 'ড্যাশবোর্ড', members: 'সদস্য তালিকা', dues: 'মাসিক চাঁদা', approvals: 'পেমেন্ট যাচাই',
    oneTime: 'এককালীন অনুদান', expenses: 'খরচ', reports: 'হিসাব বিবরণী', notices: 'নোটিশ', settings: 'সেটিংস',
    team: 'দায়িত্বপ্রাপ্তরা', myDues: 'আমার চাঁদা', myCard: 'সদস্য কার্ড', viewSite: 'ওয়েবসাইট দেখুন', more: 'আরও',
  },
  common: {
    loading: 'লোড হচ্ছে…', save: 'সংরক্ষণ করুন', saved: 'সংরক্ষিত হয়েছে', cancel: 'বাতিল', add: 'যোগ করুন', submit: 'পাঠান',
    close: 'বন্ধ করুন', search: 'খুঁজুন', all: 'সব', paid: 'পরিশোধিত', due: 'বাকি', waived: 'মওকুফ', submitted: 'যাচাই চলছে',
    approved: 'যাচাইকৃত', rejected: 'বাতিল', approve: 'যাচাই করুন', reject: 'বাতিল করুন', year: 'বছর', month: 'মাস',
    amount: 'টাকার পরিমাণ', date: 'তারিখ', name: 'নাম', phone: 'মোবাইল নম্বর', method: 'পরিশোধের মাধ্যম', status: 'অবস্থা',
    copy: 'কপি', copied: 'কপি হয়েছে', none: 'এখনও কিছু নেই', demo: 'নমুনা তথ্যসহ প্রোটোটাইপ',
    resetDemo: 'নমুনা তথ্য আগের মতো করুন', error: 'কোথাও সমস্যা হয়েছে', retry: 'আবার চেষ্টা করুন', fund: 'খাত',
    receipt: 'রসিদ', category: 'খাত', description: 'বিস্তারিত', title: 'শিরোনাম', next: 'পরের ধাপ', back: 'আগের ধাপ',
    taka: 'টাকা', optional: 'ঐচ্ছিক', perMonth: '/ মাস', seeAll: 'সব দেখুন', anonymous: 'নাম প্রকাশে অনিচ্ছুক',
  },
  home: {
    becomeMember: 'স্থায়ী সদস্য হোন', giveOnce: 'এককালীন দান করুন', seeAccounts: 'আয়-ব্যয়ের হিসাব দেখুন',
    chapterAbout: 'আমরা কারা', chapterWork: 'আমরা যা করি', chapterHow: 'আপনার টাকা যেভাবে কাজে লাগে',
    chapterImpact: 'এ বছরের হিসাব', chapterStories: 'সাম্প্রতিক কাজ', chapterCampaigns: 'চলমান সহায়তা আহ্বান',
    chapterJoin: 'পাশে থাকার দুটি উপায়', chapterNotices: 'নোটিশ বোর্ড', chapterTeam: 'পরিচালনা কমিটি',
    chapterFaq: 'যা অনেকে জানতে চান', since: '{{year}} সাল থেকে',
    how1: 'সংগ্রহ', how1d: 'স্থায়ী সদস্যদের মাসিক চাঁদা আর শুভাকাঙ্ক্ষীদের অনুদান আসে বিকাশ, ব্যাংক বা নগদে।',
    how2: 'একসাথে সিদ্ধান্ত', how2d: 'প্রতিটি আবেদন মাসিক সভায় আলোচনা হয়। বড় খরচে সদস্যদের অনুমোদন লাগে।',
    how3: 'সহায়তা পৌঁছানো', how3d: 'স্বেচ্ছাসেবকরা নিজেরাই সহায়তা পৌঁছে দেন: খাবার, ফি, ওষুধ বা মেরামত।',
    how4: 'রসিদসহ প্রকাশ', how4d: 'প্রতিটি টাকার আয়-ব্যয় রসিদসহ এখানে প্রকাশ করা হয়, যে কেউ যাচাই করতে পারেন।',
    collected: 'মোট সংগ্রহ', spent: 'মানুষের জন্য ব্যয়', balance: 'হাতে আছে', permanent: 'জন স্থায়ী সদস্য',
    supporters: 'জন শুভাকাঙ্ক্ষী', contributors: 'জন এ বছর এককালীন অনুদান দিয়েছেন',
    raisedOf: '{{goal}} এর মধ্যে {{raised}} সংগ্রহ হয়েছে', daysLeft: '{{date}} পর্যন্ত চলবে', support: 'সহায়তা করুন',
    permanentTitle: 'স্থায়ী সদস্য', permanentBody: 'প্রতি মাসে নির্দিষ্ট চাঁদা দিয়ে ফাউন্ডেশনের কাজ নিয়মিত রাখুন।',
    permanentPoints: 'প্রতি মাসে নির্দিষ্ট চাঁদা|সাধারণ সভায় ভোটাধিকার|ডিজিটাল সদস্য কার্ড|অনলাইনে নিজের চাঁদার হিসাব',
    supporterTitle: 'শুভাকাঙ্ক্ষী', supporterBody: 'যখন যতটুকু পারেন দিন। সদস্য হোন বা না হোন, প্রতিটি অনুদান হিসাবে উঠবে।',
    supporterPoints: 'যেকোনো পরিমাণ, যেকোনো সময়|দেশ বা প্রবাস থেকে|নির্দিষ্ট কাজে বা সাধারণ তহবিলে|চাইলে নাম গোপন রাখুন',
    anyAmount: 'যেকোনো পরিমাণ', apply: 'সদস্য হওয়ার আবেদন', ctaTitle: 'অনেকের অল্প অল্প, প্রতি মাসে।',
    ctaBody: 'এভাবেই একটি গ্রাম নিজের মানুষের পাশে দাঁড়ায়। আজই যুক্ত হোন।', call: 'ফোন করুন', hours: 'অফিস সময়',
  },
  contributions: {
    title: 'চাঁদা ও অনুদান', subtitle: 'স্থায়ী সদস্যদের মাসিক চাঁদা আর সবার এককালীন অনুদানের হিসাব।',
    monthlyTab: 'মাসিক চাঁদা', oneTimeTab: 'এককালীন অনুদান', pledgesTab: 'প্রতিশ্রুতি', paidCount: '{{total}} জন স্থায়ী সদস্যের মধ্যে {{paid}} জন পরিশোধ করেছেন',
    search: 'নাম দিয়ে খুঁজুন', member: 'সদস্য', nonMember: 'শুভাকাঙ্ক্ষী', totalOneTime: 'এ বছরের এককালীন অনুদান',
  },
  transparency: {
    title: 'আয়-ব্যয়ের হিসাব', subtitle: 'কত টাকা এসেছে আর কোথায় খরচ হয়েছে, রসিদসহ।', income: 'মোট আয়',
    monthlyDues: 'মাসিক চাঁদা', oneTime: 'এককালীন অনুদান', expenseList: 'টাকা যেখানে খরচ হয়েছে', funds: 'কোন খাতে কত টাকা আছে',
    viewReceipt: 'রসিদ',
  },
  donate: {
    title: 'আমাদের পাশে থাকুন', subtitle: 'স্থায়ী সদস্য হোন, অথবা যখন পারেন এককালীন দান করুন।',
    onceTab: 'এককালীন দান', joinTab: 'স্থায়ী সদস্য হোন', howTo: 'যেখানে পাঠাবেন', tellUs: 'টাকা পাঠিয়ে আমাদের জানান',
    yourName: 'আপনার নাম', anonymous: 'আমার নাম প্রকাশ করবেন না', campaign: 'কিসের জন্য দিচ্ছেন', general: 'সাধারণ তহবিল',
    txn: 'ট্রানজেকশন আইডি', thanks: 'ধন্যবাদ। আমরা যাচাই করে শীঘ্রই আপনার অনুদান হিসাবে তুলব।',
    joinIntro: 'স্থায়ী সদস্যরা প্রতি মাসে {{amount}} চাঁদা দেন। নিচের তথ্যগুলো দিন, কমিটি আপনাকে ফোন করবে।',
    village: 'গ্রাম বা এলাকা', joinThanks: 'ধন্যবাদ। আপনার আবেদন কমিটির কাছে পাঠানো হয়েছে।',
    joinSubmit: 'আবেদন পাঠান', payNow: 'টাকা পাঠিয়েছি', payLater: 'পরে দেব (প্রতিশ্রুতি)', pledgeThanks: 'আপনার প্রতিশ্রুতির জন্য ধন্যবাদ। নির্ধারিত তারিখের আগে আমরা মনে করিয়ে দেব।',
  },
  purpose: {
    label: 'টাকা কোন খাতে যাবে', hint: 'সাধারণ তহবিলের টাকা যেকোনো কাজে খরচ করা যায়। যাকাত ও ত্রাণের টাকা শুধু সেই কাজেই খরচ হয়।', funds: 'খাত', appeals: 'চলমান সহায়তা আহ্বান',
    spentFrom: 'কোন খাত থেকে খরচ',
  },
  team: {
    title: 'দায়িত্বপ্রাপ্ত ও অ্যাক্সেস', subtitle: 'যাঁরা লগইন করে এই কমিউনিটি পরিচালনা করতে পারেন। প্রত্যেকের নিজের পাসওয়ার্ড আছে।',
    invite: 'নতুন কাউকে যুক্ত করুন', send: 'আমন্ত্রণ লিংক তৈরি করুন', role: 'দায়িত্ব', phoneHint: 'এই নম্বরে হোয়াটসঅ্যাপে লিংক যাবে, লগইনেও লাগবে।', email: 'ইমেইল', emailHint: 'থাকলে পাসওয়ার্ড ভুলে গেলে নিজেই বিনা খরচে নতুন করতে পারবেন।',
    roles: { owner: 'প্রতিষ্ঠাতা', admin: 'অ্যাডমিন', treasurer: 'কোষাধ্যক্ষ', member: 'সদস্য' },
    can: {
      owner: 'কমিউনিটি খুলেছেন। সব করতে পারেন, তাঁকে সরানো যায় না।',
      admin: 'সদস্য, হিসাব, নোটিশ, সেটিংস, আর নতুন কাউকে যুক্ত করা।',
      treasurer: 'চাঁদা জমা ও যাচাই, খরচ যোগ করা। সেটিংস নয়।',
    },
    whoCan: 'কে কী করতে পারেন', membersNote: 'সাধারণ সদস্যদের আমন্ত্রণ লাগে না। তাঁরা Google দিয়ে লগইন করে নিজের চাঁদা ও সদস্য কার্ড দেখেন।', resetFor: '{{name}}-এর পাসওয়ার্ড রিসেট লিংক', resetTitle: 'পাসওয়ার্ড রিসেট লিংক', resetBody: 'লিংকটি {{name}}-কে পাঠান। তিনি নিজেই নতুন পাসওয়ার্ড ঠিক করবেন। আপনি তা দেখতে পাবেন না।', waInvite: 'আসসালামু আলাইকুম {{name}}, আপনাকে আমাদের কমিউনিটির দায়িত্বে যুক্ত করা হয়েছে। পাসওয়ার্ড ঠিক করতে এই লিংকে যান: {{link}}', waReset: '{{name}}, নতুন পাসওয়ার্ড ঠিক করতে এই লিংকে যান: {{link}}', whatsapp: 'হোয়াটসঅ্যাপে পাঠান ({{phone}})',
    waiting: 'এখনো যোগ দেননি', invitedOn: '{{date}} আমন্ত্রিত', lastSeen: 'শেষ লগইন {{date}}', roleFor: '{{name}}-এর দায়িত্ব', roleChanged: 'দায়িত্ব বদলানো হয়েছে',
    sentTitle: 'আমন্ত্রণ লিংক তৈরি', sentBody: 'লিংকটি {{name}}-কে পাঠান। তিনি লিংকে ঢুকে নিজের পাসওয়ার্ড ঠিক করবেন। আপনি তা দেখতে বা ঠিক করে দিতে পারবেন না।',
    copy: 'কপি', copied: 'কপি হয়েছে', linkNote: 'লিংকটি একবারই কাজ করবে, ৭ দিন পর মেয়াদ শেষ। পাঠাতে কোনো খরচ নেই।',
    resend: 'নতুন লিংক তৈরি করুন', resent: 'নতুন লিংক তৈরি হয়েছে', showLink: 'আমন্ত্রণের লিংক দেখুন',
    remove: '{{name}}-কে সরান', removeTitle: 'দায়িত্ব থেকে সরাবেন?', removeBody: '{{name}} আর লগইন করতে পারবেন না। তাঁর আগের সব হিসাব থেকে যাবে।', removeConfirm: 'সরিয়ে দিন', removed: 'সরিয়ে দেওয়া হয়েছে',
  },
  invite: {
    title: 'স্বাগতম, {{name}}', resetTitle: '{{name}}, নতুন পাসওয়ার্ড ঠিক করুন', resetSubtitle: 'অ্যাডমিন আপনাকে এই লিংক পাঠিয়েছেন। {{community}}-এর জন্য নতুন পাসওয়ার্ড দিন।', subtitle: 'আপনাকে {{community}}-এ {{role}} হিসেবে যুক্ত করা হয়েছে। শেষ করতে একটি পাসওয়ার্ড ঠিক করুন।',
    password: 'নতুন পাসওয়ার্ড', confirm: 'আবার লিখুন', rule: 'কমপক্ষে ৮ অক্ষর।', submit: 'পাসওয়ার্ড সংরক্ষণ করে লগইন করুন',
    short: 'কমপক্ষে ৮ অক্ষর দিন।', mismatch: 'দুটি পাসওয়ার্ড মিলছে না।',
    expired: 'এই লিংকটি আর কাজ করছে না', expiredHelp: 'হয়তো আগেই ব্যবহার হয়েছে বা মেয়াদ শেষ। অ্যাডমিনের কাছে নতুন লিংক চান।',
  },
  forgot: {
    title: 'পাসওয়ার্ড নতুন করে ঠিক করুন', phoneHelp: 'আপনার অ্যাকাউন্টের ইমেইল লিখুন। ইমেইলে ৬ অঙ্কের একটি কোড যাবে।', email: 'ইমেইল',
    noEmail: 'অ্যাকাউন্টে ইমেইল নেই? কমিউনিটির অ্যাডমিনকে বলুন। তিনি হোয়াটসঅ্যাপে রিসেট লিংক পাঠাতে পারবেন।',
    send: 'ইমেইলে কোড পাঠান', codeHelp: '{{email}} নিবন্ধিত থাকলে কোড পৌঁছে যাবে। স্প্যাম ফোল্ডারও দেখুন।', demoCode: 'প্রোটোটাইপ: আসলে কোনো ইমেইল যায় না। কোড 123456 ব্যবহার করুন।',
    code: '৬ অঙ্কের কোড', newPassword: 'নতুন পাসওয়ার্ড', save: 'নতুন পাসওয়ার্ড সংরক্ষণ করুন', back: 'লগইনে ফিরে যান',
  },
  login: {
    title: 'লগইন', google: 'Google দিয়ে লগইন', googleHelp: 'সদস্যরা: নিজের ইমেইলের Google অ্যাকাউন্ট দিয়ে ঢুকুন।', or: 'অথবা মোবাইল নম্বর বা ইমেইল ও পাসওয়ার্ড দিয়ে', already: 'আপনি {{name}} ({{role}}) হিসেবে লগইন করা আছেন', alreadyHelp: 'লগআউট না করা পর্যন্ত এই ব্রাউজার আপনার লগইন মনে রাখে। অন্য ভূমিকায় দেখতে চাইলে লগআউট করুন।', switch: 'লগআউট করে অন্য ভূমিকা বাছুন', subtitle: 'সদস্যরা Google দিয়ে ঢুকতে পারেন। দায়িত্বপ্রাপ্তরা মোবাইল নম্বর বা ইমেইল ও পাসওয়ার্ড দিয়ে।', wrong: 'মোবাইল নম্বর বা পাসওয়ার্ড ভুল।',
    phoneOrEmail: 'মোবাইল নম্বর বা ইমেইল', password: 'পাসওয়ার্ড', asRole: 'অথবা নমুনা অ্যাকাউন্ট দিয়ে দেখুন (প্রোটোটাইপ)', forgot: 'পাসওয়ার্ড মনে নেই?',
    roles: { owner: 'প্রতিষ্ঠাতা', admin: 'অ্যাডমিন', treasurer: 'কোষাধ্যক্ষ', member: 'সদস্য' },
    roleHelp: {
      admin: 'সবকিছু: সদস্য, হিসাব আর সেটিংস',
      treasurer: 'চাঁদা জমা ও যাচাই, খরচ যোগ করা',
      member: 'নিজের চাঁদা, রসিদ আর সদস্য কার্ড',
    },
  },
  dash: {
    hello: 'আসসালামু আলাইকুম, {{name}}', overview: '{{year}} সালের এখন পর্যন্ত অবস্থা।', pending: 'যাচাইয়ের অপেক্ষায় থাকা পেমেন্ট',
    outstanding: 'যাঁদের চাঁদা সবচেয়ে বেশি বাকি', monthly: 'মাসভিত্তিক আয় ও ব্যয়', in: 'আয়', out: 'ব্যয়',
    recordPayment: 'চাঁদা জমা নিন', recordGift: 'অনুদান জমা নিন', addExpense: 'খরচ লিখুন', addMember: 'সদস্য যোগ করুন',
    postNotice: 'নোটিশ দিন', paymentRate: 'সব চাঁদা পরিশোধ করেছেন', noPending: 'যাচাই করার মতো কিছু নেই।',
    applications: 'সদস্যপদের আবেদন',
  },
  members: {
    title: 'সদস্য তালিকা', add: 'সদস্য যোগ করুন', village: 'গ্রাম', blood: 'রক্তের গ্রুপ', type: 'সদস্যের ধরন',
    joined: 'যোগদান', permanent: 'স্থায়ী সদস্য', supporter: 'শুভাকাঙ্ক্ষী', active: 'সক্রিয়', inactive: 'নিষ্ক্রিয়',
    pending: 'আবেদনকারী', added: 'সদস্য যোগ হয়েছে', count: 'মোট {{n}} জন', approveApp: 'গ্রহণ করুন', applied: '{{date}} তারিখে আবেদন',
    typeHelp: 'স্থায়ী সদস্যরা প্রতি মাসে চাঁদা দেন। শুভাকাঙ্ক্ষীরা মাঝে মাঝে অনুদান দেন, তাঁদের মাসিক চাঁদা নেই।',
  },
  duesPage: {
    title: 'মাসিক চাঁদা', subtitle: 'শুধু স্থায়ী সদস্যদের জন্য। চাঁদা জমা নিতে লাল ঘরে চাপ দিন।',
    record: '{{name}} এর চাঁদা জমা', total: 'মোট', txnHelp: 'বিকাশ, নগদ ও ব্যাংকের জন্য দরকার',
    recorded: 'চাঁদা জমা হয়েছে',
  },
  gifts: {
    title: 'এককালীন অনুদান', subtitle: 'মাসিক চাঁদার বাইরে সদস্য ও শুভাকাঙ্ক্ষীদের অনুদান।',
    record: 'অনুদান জমা নিন', fromMember: 'সদস্যের কাছ থেকে', fromOther: 'অন্য কারও কাছ থেকে', pickMember: 'সদস্য বাছুন',
    recorded: 'অনুদান জমা হয়েছে', note: 'মন্তব্য',
  },
  pledges: {
    title: 'প্রতিশ্রুতি', subtitle: 'যাঁরা টাকা দেওয়ার কথা দিয়েছেন। টাকা হাতে এলেই তবে আয় হিসেবে গোনা হয়।',
    new: 'নতুন প্রতিশ্রুতি লিখুন', promised: 'প্রতিশ্রুত', paidSoFar: 'পরিশোধ', remaining: 'বাকি', dueBy: '{{date}} এর মধ্যে',
    overdue: 'সময় পেরিয়ে গেছে', receive: 'টাকা জমা নিন', cancel: 'বাতিল করুন', recorded: 'প্রতিশ্রুতি লেখা হয়েছে',
    received: 'টাকা জমা হয়েছে', totalPending: 'প্রতিশ্রুত কিন্তু এখনও বাকি', dueDate: 'কবের মধ্যে দেবেন',
    receiveTitle: '{{name}} এর কাছ থেকে টাকা জমা', campaignPledged: 'আরও {{amount}} এর প্রতিশ্রুতি আছে', receivedTab: 'জমা হওয়া অনুদান',
    status: { pending: 'বাকি', partial: 'আংশিক পরিশোধ', paid: 'পরিশোধিত', cancelled: 'বাতিল' },
  },
  approvals: { title: 'পেমেন্ট যাচাই', subtitle: 'সদস্যরা জানিয়েছেন তাঁরা টাকা পাঠিয়েছেন। ট্রানজেকশন আইডি মিলিয়ে যাচাই করুন।', txn: 'TrxID' },
  expensesPage: {
    title: 'খরচ', add: 'খরচ লিখুন', file: 'রসিদ (PDF বা ছবি)', added: 'খরচ যোগ হয়েছে', total: 'মোট খরচ',
  },
  reports: { title: 'হিসাব বিবরণী', top: 'নিয়মিত চাঁদাদাতা', owing: 'যাঁদের চাঁদা সবচেয়ে বেশি বাকি', export: 'CSV ডাউনলোড', donations: 'এককালীন অনুদান' },
  noticesPage: { title: 'নোটিশ', add: 'নোটিশ দিন', body: 'বার্তা', pin: 'সবার উপরে রাখুন', posted: 'নোটিশ প্রকাশিত হয়েছে' },
  settings: {
    title: 'কমিউনিটি সেটিংস', branding: 'নাম ও চেহারা', nameEn: 'ইংরেজিতে নাম', nameBn: 'বাংলায় নাম',
    tagline: 'স্লোগান', brand: 'প্রধান রং', accent: 'বিশেষ রং', logo: 'লোগো', logoUpload: 'লোগো আপলোড করুন', logoChange: 'লোগো বদলান', logoRemove: 'মুছে ফেলুন', logoHelp: 'PNG, JPG বা SVG, ৫ MB-এর মধ্যে। বর্গাকার ছবি সবচেয়ে ভালো দেখায়।', logoError: '৫ MB-এর কম একটি ছবি বাছুন।', logoText: 'সংক্ষিপ্ত নাম (অক্ষর)', logoTextHelp: 'লোগো না থাকলে এটি দেখাবে, সদস্য নম্বরেও ব্যবহার হয়।', modules: 'ফিচারসমূহ',
    modulesHelp: 'আপনার কমিউনিটির যা দরকার নেই, বন্ধ করে দিন। মেনু ও পাতা সঙ্গে সঙ্গে বদলে যাবে।',
    language: 'প্রধান ভাষা', dues: 'স্থায়ী সদস্যদের মাসিক চাঁদা (৳)', visibility: 'কারা দেখতে পাবেন',
    contributionsVis: 'চাঁদা ও অনুদানের তালিকা', financesVis: 'আয়-ব্যয়ের হিসাব', public: 'সবাই', membersOnly: 'শুধু সদস্যরা',
    payments: 'টাকা পাঠানোর অ্যাকাউন্ট', homepage: 'প্রথম পাতার লেখা', headline: 'মূল বাক্য', intro: 'সংক্ষিপ্ত পরিচিতি',
    story: 'আমাদের গল্প',
    moduleNames: {
      members: 'সদস্য তালিকা', dues: 'মাসিক চাঁদা', donations: 'এককালীন অনুদান', expenses: 'খরচ', reports: 'হিসাব বিবরণী',
      notices: 'নোটিশ বোর্ড', campaigns: 'সহায়তা আহ্বান', funds: 'খাত আলাদা রাখা (যাকাত, ত্রাণ)',
    },
  },
  portal: {
    title: 'আমার চাঁদা', owe: 'আপনার বাকি', allClear: 'আপনার কোনো চাঁদা বাকি নেই। ধন্যবাদ!', payNow: 'আমি টাকা পাঠিয়েছি',
    history: 'আমার পেমেন্টসমূহ', card: 'সদস্য কার্ড', memberNo: 'সদস্য নম্বর', since: 'সদস্য হয়েছেন',
    reported: 'ধন্যবাদ। কোষাধ্যক্ষ শীঘ্রই আপনার পেমেন্ট যাচাই করবেন।', choose: 'কোন কোন মাসের?',
    downloadReceipt: 'রসিদ', supporterNote: 'আপনি শুভাকাঙ্ক্ষী সদস্য, তাই আপনার মাসিক চাঁদা নেই। যেকোনো সময় “দান করুন” পাতা থেকে অনুদান দিতে পারেন।',
  },
  platform: {
    hero: 'আপনার সংগঠনের সদস্য আর হিসাব, এক জায়গায়',
    heroSub: 'মাসিক চাঁদা, এককালীন অনুদান, খরচ আর হিসাব বিবরণী, সবার জন্য খোলা। ছোট সংগঠনের জন্য বিনামূল্যে, বাংলা ও ইংরেজিতে।',
    start: 'আপনার সংগঠন শুরু করুন', demo: 'একটি নমুনা সংগঠন দেখুন',
    f1: 'খোলা হিসাব', f1d: 'সদস্য ও দাতারা রসিদসহ প্রতিটি টাকার আয়-ব্যয় দেখতে পান।',
    f2: 'চাঁদা তুলতে দৌড়ঝাঁপ নেই', f2d: 'সদস্যরা বিকাশ বা নগদে দিয়ে জানান, কোষাধ্যক্ষ এক চাপে যাচাই করেন।',
    f3: 'আপনার সংগঠনের মতো করে', f3d: 'নিজের নাম, রং, ভাষা, গল্প, আর শুধু যে ফিচারগুলো দরকার।',
    wizard: 'আপনার সংগঠন সাজিয়ে নিন', step: 'ধাপ {{n}} / {{total}}', basics: 'মূল তথ্য', look: 'চেহারা',
    modules: 'ফিচার', duesStep: 'চাঁদা', payStep: 'পেমেন্ট', done: 'সংগঠন তৈরি করুন', created: 'আপনার সংগঠন প্রস্তুত',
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
