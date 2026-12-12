# CommunityHub: everything built so far

Last updated: 13 December 2026 (Bangladesh time).

This is a plain-language record of what CommunityHub is, how it runs, what has been built, and the
decisions made along the way. It contains no passwords or keys. The dated, row-by-row history is
in [PROGRESS.md](PROGRESS.md), and the setup guides are [SETUP-HOSTING.md](SETUP-HOSTING.md) and
[SETUP-EXTRAS.md](SETUP-EXTRAS.md).

---

## 1. What CommunityHub is

It started as a PHP site for one community fund, the Gunaighor Community Foundation (গুনাইঘর
কমিউনিটি ফাউন্ডেশন). That site tracked members, monthly payments, gifts and expenses with PDF
receipts. CommunityHub rebuilds it as **one platform for many communities**: a village foundation, a
mosque committee, a club or an alumni group. Each one gets its own pages, members, money records,
colours, logo, language and features, and runs its accounts in the open.

- **Languages:** Bangla (default) and English, switchable on every page.
- **Money:** Taka, stored to the poisha so totals never drift.
- **Dates:** Bangladesh time.

## 2. Where it runs (all on free plans)

| Part | Service | Address | Notes |
| --- | --- | --- | --- |
| Website | Vercel (free) | https://communityhub-lilac.vercel.app | Deploys automatically from GitHub `main` (`apps/web`) |
| Server (API) | Render (free, Singapore) | https://communityhub-api-5k9r.onrender.com | Deploys automatically from `main` (`apps/api`) |
| Database | MongoDB Atlas M0 (free, 512 MB) | cluster `communityhub` | Real data in database `communityhub`, tests in `communityhub_test` |
| Code | GitHub (private) | `mehadishameem/communityhub` | Tests run on every change |
| Email | Brevo (free, 300 a day) | — | Sender `CommunityHub <srshamim0.23@gmail.com>`, verified |
| Google sign-in | Google Cloud project "CommunityHub" | — | Client ID added on Render |

**How they fit together.** The website calls `/api/...` on its own address, and Vercel forwards
those calls to Render. This makes the login cookie "first-party", so it works on phones and
browsers that block third-party cookies.

**Keep-alive.** Render's free server sleeps after 15 idle minutes and then takes 30 to 50 seconds to
wake. A free GitHub job (`keep-awake`) calls the server every 10 minutes so it stays awake. The paid
Render plan (about $7 a month) isn't needed.

**Secrets** (database password, login signing keys, Brevo key, owner password) are stored only on
Render and in GitHub secrets. They are never in the code or in chat.

## 3. What people can do

### Visitors (no login)
- Community home page: story, services, impact, committee, FAQs, notices, appeals, and totals since
  the start (received, spent, in hand).
- **Contributions:** who has paid which month, and gifts. The community can make this members-only.
- **Finances:** every expense, with receipt PDFs or photos to open. This can also be members-only.
- **Donate:** payment methods (bKash, Nagad, bank, cash). A visitor can report a gift, which stays
  "waiting" until the treasurer confirms it.
- **Contact** page, and a request to join.
- The CommunityHub home page lists all live communities.

### Members
- My dues: what's paid and what's owed, and they can report a payment with its bKash transaction ID.
- Member card.
- **My account:** change name, email and password.

### Committee (owner, admin, treasurer)
- **Dashboard:** this year and all-time totals.
- **Monthly dues grid:** record payments by month.
- **Payment checks:** confirm or reject payments and gifts that members or visitors reported.
- **Gifts:** one-time donations, including anonymous ones.
- **Members:** add, edit, approve join requests, change type (permanent/monthly or supporter) and
  status. Members get numbers like GCF-001.
- **Expenses:** with funds (খাত) and an attached receipt (PDF, JPG or PNG, up to 4 MB).
- **Funds, appeals (campaigns) and promises (pledges).**
- **Notices.**
- **Reports:** yearly summary, top payers, most owed, CSV download.
- **Team:** invite admins and treasurers, change roles, make a password-reset link to send on
  WhatsApp. Only the owner manages admins, and nobody can act on the owner.
- **Settings:** name, logo, colours, language, monthly amount, features on or off, who can see
  contributions and finances, payment methods, home-page text, and whether the community appears
  in the public list.

### CommunityHub admin (you)
- **Dashboard → CommunityHub admin:** approve, reject, close or reopen communities, and set custom web
  addresses (domains).

### Activity log (tamper-evident)
Every change is saved together with a record of it: who made it, when, from which device, and the
before and after values of each field. Records can't be edited or deleted. Each record is chained
to the one before it with a secret fingerprint, so any tampering shows up. Logins and failed login
attempts are recorded too: logins are kept for 1 year, failed attempts for 90 days.

### Security
- Passwords are hashed and never stored in plain text.
- After 10 wrong passwords in a row, the account locks for 30 minutes.
- The login key lasts 15 minutes and renews itself from a 30-day cookie. A stolen, already-used
  cookie is detected and that session is shut.
- Changing or resetting a password logs out every other device.
- Visitors never see phone numbers or transaction IDs.
- Each community's data is kept apart. Every database query has to name its community.

## 4. Your old data (MySQL import)

The old site's database dump (dated 26 March 2026) was imported once, through an owner-only import
that shows a report first and can safely be run again. **Old admin accounts and passwords were not
imported.** You chose to keep only the "added by" name on each record.

**Members: 83.**
- The old database's highest member ID is 91, but it holds only **85 members**. IDs 36, 59, 74, 80, 82
  and 83 had been deleted on the old site.
- **#73 "নাম প্রকাশে অনিচ্ছুক"** isn't a person. Their payments became **anonymous gifts**.
- **#76 and #77** were the same person, "মোঃ রাজু (নোয়াখালী)", so they were **merged into one
  member** with all his payments.
- 85 − 1 − 1 = **83**. Nobody real is missing.

**Permanent (monthly) members: 13.** These were set on 13 December 2026, and their dues start from
December 2026. Everyone else is a supporter, who gives when they can.
মো: মোতালিব · মো: আরিফুল · মেহেদি হাসান শামীম · মো: হাসান মুন্সী (GCF-009) · মো: ইউসুফ মুন্সী ·
মো: বিল্লাল (ভাতিজা) · মো: বিল্লাল হোসেন (বড়) · মো: বিল্লা হোসেন (ছোট) · মোঃসাদ্দাম ·
মোঃ সজল মুন্সী (GCF-018) · মো: ফারুক ভাই · মোঃ রাজু (নোয়াখালী) · মোঃ শামীম হুজুর (পাহাড়পুর).
মো: হাসান মুন্সী (ছোট) and মোঃ সজল (উত্তর বাড়ি) are different people and remain supporters.

**Payments: 68, imported as gifts.** One is still waiting for a check, as it was on the old site.
- 2026 payments (29) keep their exact payment date.
- 2025 payments (39) had only a month and year, with no day. They are dated the 1st of that month,
  and each note keeps the original, for example "পুরনো সাইট: June 2025".
- The old payment table never had an "added on" time, so there is none to keep.

**Expenses: 3.** Each keeps its date, its description and its original "added on" time from the old
site.

| Expense | Date | Amount | Receipt |
| --- | --- | --- | --- |
| ঈদুল আযহা ২০২৫ এর উপহার | 6 Jul 2025 | ৳18,020 | EIDULADHAGIFT2025.pdf ✓ |
| জরুরি চিকিৎসা সহযোগিতা | 10 Mar 2026 | ৳5,320 | no receipt yet |
| ঈদুল ফিতর ২০২৬ এর উপহার | 26 Mar 2026 | ৳20,465 | eidcost26.pdf ✓ |

**Totals (they match the old site):**
- 2025 gifts: ৳20,280
- 2026 gifts: ৳24,630
- Expenses: ৳43,805
- **Since the start: received ৳44,910, spent ৳43,805, in hand ৳1,105.**

Earlier, the pages showed 2026 only, which made the totals look wrong. They now show all years.

## 5. Speed work

Measured from GitHub's US servers, data calls dropped from 400–900 ms to about 250–400 ms. About
280 ms of that is just the distance, so it's faster from Bangladesh.
- The server keeps each community's settings in memory for a minute.
- Login checks are done in one database round trip instead of several.
- Public pages are cached by Vercel's network for 30 seconds, and only for visitors who aren't
  logged in.
- Pages open instantly from data saved on the phone, then refresh quietly in the background. That
  saved data is wiped on logout.
- Grey **skeleton** shapes replaced the spinning circle on every page.
- The free keep-alive ping (see section 2).
- **Possible later:** the database is about 84 ms from the server. Moving Atlas to Singapore, next
  to Render, would speed things up further and is still free. It needs a new cluster and a data copy.

## 6. Many communities

- **Anyone can start a community** at `/start`. Steps: names and a web address, which is checked
  as you type; logo and colours; features; monthly amount; payment methods; your account.
- The person who creates it becomes its **owner** and is logged in straight away.
- **Approval:** a new community is "waiting for approval". The owner can set everything up, while
  visitors see a "waiting" notice. You approve it from **CommunityHub admin**. To skip approval,
  add `AUTO_APPROVE_COMMUNITIES=1` on Render.
- Someone who already has an account can own a second community by entering that account's password.
- **Roles are per community.** The same person can be treasurer in one and a member in another.
- A browser stays logged in to one community at a time. Logging in to another replaces it.
- **Custom domains** (like gunaighor.org) are ready. Add the domain on Vercel and to `APP_URL` on
  Render, then set it in CommunityHub admin. See SETUP-EXTRAS.md, part 5.

## 7. Extras: status on 13 December 2026

| Extra | Status |
| --- | --- |
| Google sign-in | **On.** Each person adds their Gmail under **My account** first. The Google project must be **published** (Audience → Publish app) for everyone to use it. |
| Password-reset codes by email (Brevo) | **Being set up.** The sender is verified. It switches on once `BREVO_API_KEY`, `MAIL_FROM` and `MAIL_FROM_NAME` are on Render. Until then, admins send reset links from the Team page. Emails from a Gmail sender may land in Spam. |
| Receipt storage on Cloudflare R2 | Built and **off**. Not needed yet: receipts fit in the database. Switch on when the database nears 400 MB. |
| Custom domain | Built. No domain added yet. |

## 8. Still to do / open items

- Finish Brevo (the key on Render), then test "Forgot password" with your email.
- Upload the receipt for "জরুরি চিকিৎসা সহযোগিতা" if there is one.
- Delete the leftover GitHub branch `receipts-upload`. I couldn't delete it from here.
- Optional: move Atlas to Singapore for speed.
- Optional: buy a domain.
- Ideas for later: SMS reminders, monthly reports by email, and online payment through bKash.

## 9. Tests and checks

- **CI:** about 90 server tests run on a real database on every change (logins, permissions,
  community isolation, money totals, activity chain, import, approvals, Google sign-in, reset codes,
  receipts), plus 26 website tests. All pass.
- **Live check** (GitHub Actions → "Live check"): opens the website and API, checks that private data
  needs a login, prints totals, opens both receipts, and lists the communities and which extras are on.

**Helper workflows** (GitHub → Actions, run by hand): first owner, import old data, attach receipts,
make CommunityHub admin, set member types, restore old "added on" times, speed check.

## 10. Working on the code

- **Update your local copy:** `git pull` in the `communityhub` folder, or download the ZIP from GitHub.
  Then run `npm ci` in `apps/api` and in `apps/web`.
- **Run the website with sample data:** in `apps/web`, run `VITE_DEMO=1 npm run dev`.
- **Run the server:** in `apps/api`, copy `.env.example` to `.env`, fill it in, then run `npm run dev`.
- **Publish a change:** push to `main`. Vercel and Render deploy it by themselves in a few minutes.
