# CommunityHub progress log

Last updated: 13 December 2026 (live on the real API, old data imported, many communities, Google sign-in).

**Full plain-language summary of everything built so far: [PROJECT-SUMMARY.md](PROJECT-SUMMARY.md).**

This file records what has been built so far, the decisions behind it, and what comes next. Keep it
up to date at the end of each work session, so anyone (including a new developer or a future AI
session) can pick up the work without the chat history.

- **Plan document:** [Universal community platform plan](https://claude.ai/artifact/UvjJwaYqoCXA9PXBK2A2cr)
- **Code:** this repository (`mehadishameem/communityhub`, private). The app is in `apps/web`.
- **Live demo:** Vercel deploys the `main` branch automatically. The project uses root directory
  `apps/web` and the Vite preset. The address is under **Domains** on the Vercel project page.

---

## 1. Goal

The starting point is a PHP website for a single community fund in Gunaighor, Debidwar, Cumilla. It
tracks bKash and bank donations, monthly payments, expenses with PDF receipts, and simple
analytics. The goal is to turn it into **CommunityHub**: one platform where *any* community can sign
up and run its members, dues, donations and spending in the open. That could be a village
foundation, a mosque committee, a club or an alumni group. Each community sets its own name, logo,
colours, content, funds and features.

**Stack chosen:** MongoDB, Express, React, Node.js (MERN), with Bangla and English.

## 2. Decisions the owner has made

| Question | Decision |
| --- | --- |
| Name | **communityHub** |
| Price | Free tool to start. Might charge later if many communities use it. |
| Hosting | Free tiers first. Invest only if it works out. |
| Online payment (bKash API, SSLCommerz) | **Not in phase 1.** Members pay by bKash, Nagad, bank or cash, then a treasurer verifies. |
| Languages | Bangla and English are enough. |
| SMS | **No SMS costs for login.** Invites and resets use free WhatsApp links and email codes. Members log in with Google. SMS dues reminders may come later as a paid add-on. |
| Repository | GitHub `mehadishameem/communityhub` (private, monorepo) |
| Build order | **Frontend first.** Design and test every screen on sample data, then build the backend. |
| Member types | **Permanent members** pay a fixed amount every month. **Supporters** (members or not) give occasionally. |
| Promises | Someone can promise an amount (e.g. ৳500) that stays pending until paid, and can be paid in parts. |

## 3. Problems found in the old PHP app

These issues matter for the move to the new app, and the old site should not be left as it is.

1. **Passwords are stored and compared as plain text** (`login.php`), and the database user is `root`
   with no password.
2. **`analytics.php` has no login check.** Anyone with the URL can see every member's dues.
3. **Logout doesn't work.** The admin Logout button goes to `index.php` instead of `logout.php`, so the
   session never ends.
4. **Broken redirect.** Normal users are sent to `normal_user.php`, which doesn't exist (the files are
   `normaluser.php` and `normaluser2.php`).
5. **Members can't log in.** Members are just names, not linked to login accounts, so they can't see
   their own history.
6. **No audit trail.** Editing a payment deletes and re-inserts it.
7. **Receipts are in a public folder.** `uploads/expenses/` also holds files that look personal (CVs, a
   biodata, lab reports) rather than receipts. **Review these before any migration**, and don't copy
   them into the new system.
8. **Everything is hard-coded:** names, phone numbers, bank details and language. This is the main
   thing stopping other communities from using it.

During migration, old accounts must be forced to set a new password. Plain-text passwords must never
be carried over.

## 4. What the prototype does today

The prototype is a working React app running on **sample data through a mock API** (Mock Service
Worker). Every screen calls the same `/api/v1/...` URLs the real backend will serve, so moving to
the real backend means switching off the mock and nothing else.

### 4.1 Platform

- **Landing page** (`/`) explains CommunityHub to new communities.
- **Setup wizard** (`/start`) creates a community in a few steps: name, logo and colours, features to
  turn on, then monthly amount and payment accounts. Whoever creates it becomes the **Owner**.
- **Multi-community addresses:** each community lives at `/c/<slug>/...`. The sample one is
  `/c/gunaighor`.

### 4.2 Public website (one per community)

- **Home page told as a story.** It's a long scrolling page in numbered chapters:
  - The hero shows this year's money in, spent and in hand.
  - 01 About us (story and quote)
  - 02 Our work (service cards with icons)
  - 03 How the money works
  - 04 Impact numbers
  - 05 Real stories
  - 06 Appeals (progress bars, plus money promised but not yet paid)
  - 07 Two ways to join (permanent member or supporter)
  - 08 Notices
  - 09 Committee
  - 10 Questions and answers
  - A closing call to action

  Any section with no content hides itself.
- **Contributions page** (চাঁদা ও অনুদান) has three tabs: monthly dues (who has paid this month),
  one-time gifts, and promises.
- **Accounts page** (আয়-ব্যয়) shows income, spending, balance, a monthly chart and money in each fund.
- **Donate page** has two tabs:
  - *Give once.* Pay now (bKash or Nagad with a transaction ID, bank, or cash), or **give later**, which
    records a promise with a phone number and due date.
  - *Become a member.* This is an application form that admins accept.
  - One plain question, "what is this money for?", replaces separate fund and appeal choices.
- **Contact page**, using the community's own contact details.
- The **logo** appears in the header, footer, dashboard, member card and browser tab.
- A **Bangla / English toggle** on every page. The Bangla is written to read naturally.

### 4.3 Logging in and accounts

- **Members** log in with **Google**. In the prototype this signs in a sample member.
- **Committee members** (owner, admin, treasurer) log in with a **phone number or email plus a
  password**.
- **Roles:**
  - **Owner** can do everything and can't be removed.
  - **Admin** handles members, money, notices, settings and the team.
  - **Treasurer** records and verifies payments and adds expenses, but has no access to settings.
  - **Member** sees only their own dues and member card.
- **Team and access page** (দায়িত্বপ্রাপ্তরা):
  - Invite someone with a name, phone number, optional email and role. The app makes a **one-time link**
    (valid for 7 days), and the admin sends it with a **WhatsApp** button. It costs nothing.
  - The invited person opens the link and **chooses their own password**. The admin never sees or sets
    it.
  - Admins can change a person's role, make a new link, or remove them. Removed people can't log in,
    and their past records stay.
  - The **🔑 reset link** next to a name makes a one-time password-reset link to send on WhatsApp.
- **Forgot password page:** enter your email to get a free 6-digit code. If there's no email on the
  account, ask an admin for a WhatsApp reset link.
- The header shows **who is logged in** (for example "ড্যাশবোর্ড · Shameem"). If you open the login
  page while already logged in, it says so and offers to log out. This fixed earlier confusion about
  why the page sometimes showed the login screen and sometimes the dashboard: the login is
  remembered per browser.

### 4.4 Admin dashboard

- **Dashboard:** key numbers, pending approvals, the total promised but not yet paid, and quick
  actions.
- **Monthly dues** (মাসিক চাঁদা) shows a grid of permanent members by month. Click to record a payment.
  Monthly dues always go to the general fund.
- **Verify payments** (পেমেন্ট যাচাই): members who say "I paid" appear here. The treasurer checks the
  transaction ID, then approves or rejects.
- **One-time gifts** (এককালীন অনুদান) has two tabs, received gifts and promises.
  - **Promises:** each has a status of **বাকি → আংশিক পরিশোধ → পরিশোধিত** (or বাতিল).
  - Record full or part payments. Paying more than is owed is blocked.
  - A promise only counts as income once money arrives. Overdue promises are flagged.
- **Members** (সদস্য তালিকা):
  - New applications appear for an admin to accept.
  - Tabs separate permanent members and supporters, and there's a blood-group filter.
  - Accepting someone gives them a member number and starts their dues.
- **Expenses:** add spending with a category, the fund it comes from, and a receipt.
- **Reports:** regular payers, most dues owed, gift totals, and CSV download.
- **Notices:** post announcements and pin important ones.
- **Settings**, in four tabs:
  1. **নাম ও যোগাযোগ:** names in both languages, tagline, logo upload (shrunk automatically), short
     letters, colours, default language, monthly amount, and **contact details** (address, email,
     office hours, any number of phone numbers with who answers).
  2. **প্রথম পাতা:** edit every part of the home page in Bangla and English. This covers the headline,
     intro, founding year, story, quote, services (with icons), impact numbers, stories, committee and
     Q&A. Items can be added, reordered and removed.
  3. **টাকা:**
     - Payment accounts.
     - **Funds (খাত):** add, rename or remove funds. The general fund and any fund that already has
       money can't be removed.
     - **Appeals (সহায়তা আহ্বান):** create one with a goal, last date and the fund the money goes into.
       You can edit it or close it early. A closed or finished appeal stops taking money.
  4. **ফিচার:** turn features on or off (members, dues, gifts, expenses, reports, notices, appeals,
     separate funds), and choose who can see the contribution list and accounts (everyone or members
     only).

### 4.5 Member portal

- **My dues:** what I owe, an "I have paid" button (with transaction ID), and history. Supporters see a
  note instead of dues.
- **Member card:** a digital ID card with a QR code.

### 4.6 Wording decisions

- Fund words were simplified. The donation forms use one question, "**টাকা কোন খাতে যাবে**",
  instead of separate "তহবিল" and "কোন কাজে" boxes.
- "বন্যা ত্রাণ তহবিল" is now "**ত্রাণ তহবিল**".
- Expenses ask "**কোন খাত থেকে খরচ**".
- Donors are asked "**কিসের জন্য দিচ্ছেন**".
- Rule for future wording: plain everyday Bangla that a committee member understands without
  training.

## 5. Technical notes

| Item | Detail |
| --- | --- |
| App | `apps/web`: React 19, Vite 8, TypeScript, Tailwind CSS v4, React Router v8, TanStack Query v5, i18next, Recharts, lucide-react |
| Mock API | MSW v3 (`src/mocks/handlers.ts`), data in `src/mocks/data.ts`, saved in the browser's localStorage under key `communityhub-demo-db-v6`. **Bump this key whenever the data shape changes**, or returning visitors' old data can break the app. |
| Money | Stored as whole **poisha** (৳1 = 100), never as decimals. |
| Translations | `src/i18n.ts` (English and Bangla side by side) |
| Tests | Vitest + Testing Library, `src/test/app.test.tsx`, **26 tests, all passing**. Run `npm test` in `apps/web`. |
| Design | Paper and ink colours, community brand and accent colours, Fraunces / Noto Serif Bengali headings, Inter / Hind Siliguri body, a "kantha stitch" dashed line motif |
| Deploy | Vercel, from `main`, root `apps/web`. `vercel.json` and `public/_redirects` handle page links. |

Main folders in `apps/web/src`:

- `api/` holds types, the fetch client and React Query hooks.
- `mocks/` is the mock backend.
- `components/` holds shared UI, settings editors, the purpose picker, the logo upload and the pledge
  list.
- `layouts/` holds the public and dashboard frames.
- `pages/` is split into `platform`, `public`, `admin` and `member`.

## 6. Demo limits (what's not real yet)

- **No backend.** All data is sample data saved **only in the visitor's own browser**. Changes one
  person makes aren't seen by anyone else. "নমুনা তথ্য আগের মতো করুন" in the top bar resets it.
- **Logins are simulated.**
  - Demo committee password: `demo-password`.
  - Demo reset code: `123456`.
  - "Log in with Google" signs in a sample member.
  - No real email or WhatsApp message is sent by the app. The WhatsApp button only opens WhatsApp
    with the text ready.
- **Uploads stay in the browser.** Receipts and logos aren't uploaded to real storage.
- **One community only.** Creating a new community in the wizard replaces the sample one in your
  browser.
- **Not yet in Settings:** expense categories (fixed list, in English), dues rules (due date,
  reduced rates, start month), receipt layout, financial year start, social links, data export,
  ownership handover, closing a community.

## 7. Next steps

**Short term, still in the prototype:**

1. Get feedback from the committee on the live demo, and fix wording and layout.
2. Optionally add the remaining Settings items from section 6.

**Phase 1, the real backend** (`apps/api`, Express + MongoDB Atlas free tier on Render). The full,
detailed plan is in [BACKEND-PLAN.md](BACKEND-PLAN.md). It includes the **activity log** that records
every login and every admin create, edit and delete, with who did it, before and after, date and time.
In short:

1. Data models: communities, users, memberships (role per community), members, dues, payments,
   donations, pledges, expenses, funds, campaigns, notices, invitations, audit log. Every record
   carries `communityId`.
2. Auth:
   - Passwords hashed with Argon2id or bcrypt, short-lived access tokens and refresh cookies.
   - Google sign-in (verify the Google ID token and match the email to a member).
   - One-time invite and reset links, stored hashed.
   - Free email codes (Brevo or Resend free plan).
3. Every route checks community, login and permission. Add automated tests that try to read another
   community's data and must fail.
4. Receipt and logo files go to private storage (Cloudflare R2, free 10 GB) with short-lived links.
5. Switch the React app from the mock API to the real API. The screens shouldn't need changes.
6. **Migrate Gunaighor's data** from the two MySQL databases with a one-time script:
   - Leave out the personal files.
   - Force new passwords.
   - Check every yearly and per-member total against the old `analytics.php` before switching
     over.
   - Run both sites in parallel for a month.

**Later:**

- PDF receipts in Bangla.
- Blood donor directory.
- Welfare requests.
- Events, meetings and polls.
- Optional paid SMS reminders.
- bKash merchant API.
- Billing, if the platform grows.

## 8. Change history

| Date | Change | Commit |
| --- | --- | --- |
| 11 Dec 2026 | Plan written. First frontend prototype (React + mock API), deployed to Vercel | `4155c91` |
| 11 Dec 2026 | Redesign: story-style home page, two member types, natural Bangla | `02615ca` |
| 12 Dec 2026 | Promises (pledges): pending until paid, partial payments | `815084a` |
| 12 Dec 2026 | One "what is this money for" picker; relief fund renamed | `c6bd3c8` |
| 12 Dec 2026 | Login state made clear (who is logged in, consistent links) | `81bd25d` |
| 12 Dec 2026 | Each community can upload its own logo | `5835749` |
| 12 Dec 2026 | Team management: invites, own passwords, password reset | `d9916e6` |
| 12 Dec 2026 | No SMS: WhatsApp links, email codes, Google login for members | `36d510b` |
| 12 Dec 2026 | Settings: contact details, funds, appeals, full home page editing | `5a6e6a1` |
| 12 Dec 2026 | Progress log and detailed backend plan with activity log | `c0c8591` |
| 12 Dec 2026 | Backend step 1: `apps/api` skeleton (Express 5, Mongoose 9, settings check, community isolation plugin, error format, security headers, health check), GitHub Actions CI with a real MongoDB, Render blueprint, hosting guide | `7703771` |
| 12 Dec 2026 | Backend step 2: password login (phone or email), scrypt password hashing, lockout after 10 wrong tries, rate limits, 15-minute access tokens, rotating refresh cookie with stolen-cookie detection, logout, device list and "log out other devices", change password, my login history, activity records for every login, failed login and logout, `create-owner` set-up script. 36 API tests pass on GitHub | `fb0e60f` |
| 12 Dec 2026 | Backend step 3: activity log core. Every admin change is saved together with its record (before → after per field, who, when, device). Records can't be edited or deleted, and each one is chained to the one before with a secret fingerprint so tampering is detected (`npm run check-activity` and `/activity/integrity`). Viewer API: timeline with filters and search, one record's full details, an item's history, CSV export. Treasurers see money records only, members see none. Login records stay outside the chain and expire (logins 1 year, failed tries 90 days). 56 API tests pass on GitHub | `593ce08` |
| 12 Dec 2026 | Live: MongoDB Atlas connected and tested (manual workflow), API on Render, first owner created by a GitHub workflow (Render's free plan has no Shell), API uses the `communityhub` database even when the connection string names none | `d872ca3` |
| 12 Dec 2026 | Data APIs: members (numbers, join requests), monthly dues, payments (member reports wait for approval), gifts (website reports wait for a check), promises, expenses, funds with balances, appeals, notices, settings, yearly report, team invites and reset links. Every change goes into the activity log. Visitors never see phones or transaction IDs; contributions and finances can be members-only. 69 API tests pass on GitHub | `97fd8a4` |
| 12 Dec 2026 | Website switched to the real API: Vercel forwards `/api` to Render so the login cookie is first-party; access token in memory only; sample data only with `VITE_DEMO=1`. Read-only live check workflow passes | `3db861d` |
| 12 Dec 2026 | Old Gunaighor data imported (owner-only import, report first, repeatable): 83 members, 68 old payments as gifts (1 waiting for a check), 3 expenses. Totals match the old site: 2025 gifts ৳20,280, 2026 gifts ৳24,630, expenses ৳43,805. Old admin accounts and passwords not imported; "added by" kept on each record. Receipt PDFs still on the old host | `4b52c3e` |
| 13 Dec 2026 | Totals show all years; receipts attached; member type editable; speed: community cache, one-round-trip login check, 30-second edge cache for visitors, pages open from saved data, free keep-alive ping every 10 minutes, skeleton loaders | `dba0f21` |
| 13 Dec 2026 | Many communities: anyone can create one at `/start` (creator becomes owner, waits for approval), CommunityHub admin page (approve, reject, close, reopen, custom domains), public list of communities, custom-domain lookup. Google sign-in and email reset codes (switch on with keys), My account page, optional R2 receipt storage. Guide: `docs/SETUP-EXTRAS.md`. CI and live check pass | `465172f` |
| 13 Dec 2026 | Member count explained (85 in the old database: 1 anonymous, 2 Raju records merged → 83); 13 permanent members set; old "added on" times restored for expenses; Google sign-in switched on; Brevo sender verified; full summary written in `docs/PROJECT-SUMMARY.md` | — |
