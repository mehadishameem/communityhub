# CommunityHub backend plan (phase 1)

Status: **plan, not built yet.** Written 12 December 2026. See [PROGRESS.md](PROGRESS.md) for what
exists today.

The backend replaces the mock API that the prototype uses today. Every screen already calls the
`/api/v1/...` addresses listed below, so the React app shouldn't need redesigning. It only stops
using the mock.

---

## 1. Architecture at a glance

```
 Browser (React app on Vercel)
        │  HTTPS, JSON, httpOnly cookie
        ▼
 Express API on Render  (apps/api)
  ├─ resolve community  (from /communities/:slug)
  ├─ authenticate       (access token → user)
  ├─ authorise          (role in this community → permission)
  ├─ validate           (Zod schema per route)
  ├─ handler            (business rules, money in poisha)
  └─ activity log       (who / what / before / after / when, written in the same transaction)
        │
        ├─ MongoDB Atlas  (all data, every record carries communityId)
        ├─ Cloudflare R2  (receipts, logos: private, signed links)
        └─ Brevo / Resend (email codes, new-device alerts)
```

- **One codebase, many communities.** Every document has a `communityId`. Code can't run a query
  without it: a Mongoose plugin adds it automatically and refuses queries that lack it.
- **TypeScript everywhere.** Types and Zod validation schemas live in `packages/shared`, and the React
  app and the API both use them.

## 2. What you need to do (accounts and settings)

These are free accounts in your name. I can't create them for you, but each takes about 5 minutes.

| # | Service | What to do | What to give the developer (in Render's settings, **never in chat or code**) |
| --- | --- | --- | --- |
| 1 | **MongoDB Atlas** | Sign up, create a free **M0** cluster in the Mumbai (ap-south-1) or Singapore region, create a database user, allow access from anywhere (Render's addresses change) | `MONGODB_URI` |
| 2 | **Render** | Sign up with GitHub, create a **Web Service** from this repo, root `apps/api` | Render keeps the values below as environment variables |
| 3 | **Google Cloud** | Create a project, then an **OAuth client ID** (Web) with the site address as an authorised origin | `GOOGLE_CLIENT_ID` |
| 4 | **Brevo** or **Resend** | Sign up (free plan), verify a sender email | `EMAIL_API_KEY`, `EMAIL_FROM` |
| 5 | **Cloudflare R2** | Create a bucket `communityhub-files` (private) and an API token | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` |
| 6 | (later) **Domain** | Buy a domain when ready, e.g. `communityhub.com.bd` | DNS records for Vercel and Render |

The developer generates these: `JWT_SECRET` and `AUDIT_HASH_SECRET` (long random strings), and
`APP_URL` (the Vercel address).

**Cost:** ৳0 a month to start. The only limits are that the free Render server sleeps after about 15
minutes without visitors (the first visit then takes up to a minute), and Atlas M0 has 512 MB of
storage, which is plenty for hundreds of small communities. The first paid upgrade, if needed, is
Render Starter at about US$7 a month.

## 3. Folder structure

```
apps/api/
  src/
    app.ts                 Express app, middleware order
    server.ts              starts the server
    config.ts              reads and checks environment variables
    db.ts                  Mongo connection, tenant plugin
    middleware/
      tenant.ts            /communities/:slug → req.community
      auth.ts              access token → req.user, req.membership
      permit.ts            permit('payments.approve')
      validate.ts          Zod body/query validation
      rateLimit.ts         login and code limits
      errors.ts            one error shape: { error: { code, message, fields } }
    modules/
      auth/                login, google, invite, reset, sessions, logout
      communities/         create, settings, logo
      team/                invite, role, remove, reset link
      members/             list, add, accept, edit, deactivate
      dues/                monthly generation, grid
      payments/            record, member "I paid", approve, reject
      donations/           record, public give
      pledges/             promise, pay part, cancel
      expenses/            create, edit, receipt upload
      funds/               add, rename, remove
      campaigns/           appeals
      notices/
      reports/             summary, CSV
      activity/            audit log writer and viewer API
      files/               R2 signed upload/download
    jobs/
      monthlyDues.ts       1st of each month: create dues for permanent members
      retention.ts         nightly: remove expired login logs, sessions, codes
  test/                    Vitest + Supertest + mongodb-memory-server
```

## 4. Data model (MongoDB collections)

All money is in **poisha** (whole numbers). All times are stored in **UTC** and shown in **Asia/Dhaka**
time. Every collection except `users` and `communities` carries `communityId`, indexed first.

| Collection | Key fields | Notes |
| --- | --- | --- |
| `communities` | slug (unique), name {bn,en}, tagline, logoKey, brand, accent, locale, monthlyDue, modules, visibility, contact, paymentMethods, content (home page), createdBy, status | One per community |
| `users` | name, phone (unique, normalised), email (unique, optional), passwordHash, googleId, status, failedLogins, lockedUntil, passwordChangedAt | A person can belong to several communities |
| `memberships` | communityId, userId, role (owner/admin/treasurer/member), memberId?, status (active/invited/removed), invitedBy, invitedAt | Role is **per community** |
| `members` | communityId, memberNo, name, phone, email, village, bloodGroup, type (permanent/supporter), status (pending/active/inactive), joinedAt, userId? | A member doesn't need a login |
| `dues` | communityId, memberId, year, month, amount, status (due/pending/paid/waived) | Unique on (communityId, memberId, year, month) |
| `payments` | communityId, memberId, dueIds[], amount, method, txnRef, fund, status (pending/approved/rejected), recordedBy, approvedBy, paidAt | **Append-only**: corrections are a reversal plus a new entry |
| `donations` | communityId, donorName, memberId?, phone?, amount, method, txnRef, fund, campaignId?, pledgeId?, anonymous, date | |
| `pledges` | communityId, donorName, memberId?, phone?, amount, paid, fund, campaignId?, dueDate, status | |
| `expenses` | communityId, title, amount, date, category, fund, description, receiptKey, createdBy | |
| `funds` | communityId, name, isDefault | Balances are calculated, never stored |
| `campaigns` | communityId, title, description, goal, endsAt, fund, closed | `raised` is calculated |
| `notices` | communityId, title, body, pinned, date | |
| `tokens` | type (invite/reset/emailCode), hash, userId, communityId, expiresAt, usedAt | Only a **hash** of the link or code is stored. Expiry index removes old ones. |
| `sessions` | userId, refreshHash, device, ip, createdAt, lastSeenAt, revokedAt | Powers "log out other devices" |
| `activity` | see section 7 | **Can't be edited or deleted** |

**Deleting things:** records that touch money or members are never truly deleted. They get
`deletedAt` and `deletedBy` and disappear from normal lists, but they can be restored, and the
activity log keeps the full record.

## 5. Logging in

| Who | How | Details |
| --- | --- | --- |
| Members | **Google** | The browser gets a Google ID token. The API checks it with Google and matches the email to a member of that community. If there's no match, it says "ask your admin to add your email". |
| Committee | **Phone or email + password** | Passwords are hashed with **scrypt** (built into Node, memory-hard, recommended by OWASP alongside Argon2id; chosen to avoid a native add-on on Render), at least 8 characters, and checked against a list of common passwords. |
| New committee member | **Invite link** | An admin creates the invite, and the API makes a random 32-byte token, storing only its hash. The link is sent by WhatsApp (free) or email, works once, and expires in 7 days. The person sets their own password. |
| Forgot password | **Email code** or **admin reset link** | 6-digit code by email, valid 10 minutes, 5 tries. Without email, an admin makes a one-time reset link (logged). |

**Sessions:**
- An **access token** (JWT, 15 minutes) lives in memory.
- A **refresh token** (30 days, rotated on every use) lives in an `httpOnly`, `Secure`, `SameSite=Lax`
  cookie, and only its hash is stored in `sessions`.
- Logout revokes the session. Changing a password logs out every other session.

**Protection:**
- Login and code requests are limited to 5 per 15 minutes per phone or email and per IP address.
- After 10 failed logins the account is locked for 30 minutes, and the owner is told.
- A login from a **new device** sends the person an email: "New login to CommunityHub on Chrome,
  Dhaka, 12 Dec 7:40 PM. Not you? Reset your password."

**Your own login history:** each person can see their recent logins (time, device, approximate
place) and active sessions, with a "log out other devices" button.

## 6. Permissions and community isolation

| Permission | Owner | Admin | Treasurer | Member |
| --- | :-: | :-: | :-: | :-: |
| settings.manage (settings, funds, appeals, features) | ✓ | ✓ | | |
| team.manage (invite, roles, remove, reset links) | ✓ | ✓ | | |
| members.manage (accept, edit, deactivate) | ✓ | ✓ | | |
| payments.record / donations / pledges | ✓ | ✓ | ✓ | |
| payments.approve | ✓ | ✓ | ✓ | |
| expenses.create / edit | ✓ | ✓ | ✓ | |
| reports.view | ✓ | ✓ | ✓ | |
| activity.view (all) | ✓ | ✓ | money only | own logins only |
| ownership.transfer, community.close | ✓ | | | |

Optional setting: **two-person approval**. A payment or expense over a set amount needs a second
person to approve it, not the one who entered it.

Every request passes through `tenant → auth → permit`. Automated tests try to read, change and
delete another community's data with every role, and every one of those attempts must fail.

## 7. Activity log (audit trail)

This answers questions like "who changed this, what was it before, and when?"

### 7.1 What gets recorded

| Group | Events |
| --- | --- |
| **Logins** | login succeeded, login failed (wrong password, locked), Google login, logout, password changed, password reset requested and used, new device, all sessions logged out |
| **Team** | invite created, invite link re-made, invite accepted, role changed, person removed, reset link made, ownership transferred |
| **Money** | payment recorded, member "I paid", approved, rejected, reversed; gift recorded or edited; promise created, part-paid or cancelled; expense created, edited or deleted; receipt uploaded or replaced |
| **Members** | application received, accepted, member added, edited, type changed, deactivated, restored |
| **Settings** | any settings field changed, logo changed, feature turned on or off, visibility changed, payment account added or changed, fund added, renamed or removed, appeal created, edited, closed or reopened |
| **Content** | notice posted, edited or deleted; home page text changed |
| **Data** | report or CSV downloaded, data export requested |

Reading pages is **not** logged (too noisy), except downloads and exports.

### 7.2 What each record holds

```json
{
  "_id": "…",
  "communityId": "…",
  "at": "2026-12-12T13:40:05.120Z",
  "actor": { "userId": "…", "name": "আব্দুল মোতালিব", "role": "treasurer" },
  "action": "expense.update",
  "entity": { "type": "expense", "id": "…", "label": "বন্যার্তদের খাদ্যসামগ্রী" },
  "changes": [
    { "field": "amount", "before": 1250000, "after": 1350000 },
    { "field": "fund",   "before": "general", "after": "relief" }
  ],
  "before": { "...full record before..." },
  "after":  { "...full record after..." },
  "reason": "Receipt showed ৳13,500",
  "context": { "ip": "103.x.x.x", "device": "Chrome on Android", "place": "Dhaka, BD", "requestId": "…" },
  "seq": 1842,
  "prevHash": "…",
  "hash": "…"
}
```

- **Changes are listed field by field**, so the viewer can show "Amount ৳12,500 → ৳13,500".
- **Reasons:** editing or deleting anything to do with money asks for a short reason, which is stored.
- **Secrets are never stored.** Passwords, tokens, codes and full card or bank numbers are removed
  before writing, and phone numbers in login records are partly hidden.
- **Atomic with the change:** the log entry is written in the **same MongoDB transaction** as the
  change itself. If either fails, both fail, so a change can't happen without its record.

### 7.3 Nobody can change or delete the log

- **No API exists** to edit or delete activity records, not even for the owner.
- **The database blocks it too.** The API's database user has *insert and read only* permission on
  `activity`, so even a bug can't rewrite history.
- **Tampering shows.** Each record stores a hash of itself plus the previous record's hash (`prevHash`
  → `hash`, signed with `AUDIT_HASH_SECRET`). If anyone edits or removes a record directly in the
  database, the chain breaks, and a nightly check reports "log integrity: OK" or the first broken
  entry.
- **Copies:** a monthly export of the log (JSON) goes to R2 as an extra copy.

### 7.4 How long records are kept

| Type | Kept for |
| --- | --- |
| Money, members, settings, team | **Forever**, as long as the community exists. Accounts may need checking years later. |
| Login and logout records | **1 year**, then removed automatically (a MongoDB expiry index on those records only) |
| Failed login records | 90 days |

A community that closes keeps a downloadable copy of its log for 90 days before it's removed.

### 7.5 The activity page (কার্যক্রমের হিসাব)

A new admin page, linked as **"কে কী করেছেন"**:

- A **timeline**, newest first. For example: "১২ ডিসে, সন্ধ্যা ৭:৪০ · আব্দুল মোতালিব (কোষাধ্যক্ষ) খরচ
  বদলেছেন: বন্যার্তদের খাদ্যসামগ্রী". Each entry is in plain Bangla or English, with the time shown in
  Bangladesh time.
- **Open an entry** to see a **before → after** table, the reason, device and place.
- **Filters:** person, type (logins, money, members, settings, team), date range, and a search box
  (name, amount, transaction ID).
- **On every record:** an expense, payment, member or appeal gets a "history" button that shows only
  its own changes.
- **Download as CSV** for any filter. The download itself is logged.
- **Who sees what:**
  - Owner and Admin see everything.
  - Treasurer sees money entries only.
  - Members see only their own login history in their profile.
- **Alerts:** the owner can choose to get an email when an expense over a set amount is edited or
  deleted, when someone's role changes, or when there are many failed logins.
- **Undo for deletions:** deleted members, expenses and notices can be restored from their entry.
  The restore is also logged.

## 8. API endpoints

All addresses start with `/api/v1`. Community routes are `/communities/:slug/...`. Every reply that
changes data also writes an activity record.

| Area | Endpoints |
| --- | --- |
| Platform | `POST /communities` (create, caller becomes owner) · `GET /communities/:slug/public` |
| Auth | `POST /auth/login` · `POST /auth/google` · `POST /auth/refresh` · `POST /auth/logout` · `POST /auth/forgot` · `POST /auth/reset` · `GET /auth/me` · `GET /auth/sessions` · `DELETE /auth/sessions/:id` · `POST /auth/sessions/revoke-others` · `GET /auth/logins` (my login history) |
| Invites | `GET /communities/:slug/invites/:token` · `POST /communities/:slug/invites/:token` |
| Team | `GET/POST /team` · `PATCH /team/:id` · `DELETE /team/:id` · `POST /team/:id/resend` · `POST /team/:id/reset-link` · `POST /team/transfer-ownership` |
| Settings | `GET /settings` · `PATCH /settings` · `POST /settings/logo` (signed upload) |
| Members | `GET/POST /members` · `PATCH /members/:id` · `POST /members/:id/accept` · `DELETE /members/:id` (soft) · `POST /members/:id/restore` |
| Dues | `GET /dues?year=&month=` · `POST /dues/generate` (admin, normally automatic) · `POST /dues/:id/waive` |
| Payments | `GET/POST /payments` · `POST /payments/:id/approve` · `POST /payments/:id/reject` · `POST /payments/:id/reverse` |
| Gifts | `GET/POST /donations` · `PATCH /donations/:id` |
| Promises | `GET/POST /pledges` · `POST /pledges/:id/pay` · `POST /pledges/:id/cancel` |
| Expenses | `GET/POST /expenses` · `PATCH /expenses/:id` · `DELETE /expenses/:id` (soft, reason required) · `POST /expenses/:id/receipt` |
| Funds | `GET/POST /funds` · `PATCH /funds/:id` · `DELETE /funds/:id` |
| Appeals | `GET/POST /campaigns` · `PATCH /campaigns/:id` |
| Notices | `GET/POST /notices` · `PATCH /notices/:id` · `DELETE /notices/:id` |
| Reports | `GET /reports/summary?year=` · `GET /reports/export.csv?type=` |
| Activity | `GET /activity?actor=&type=&from=&to=&q=&page=` · `GET /activity/:id` · `GET /activity/entity/:type/:id` · `GET /activity/export.csv` · `GET /activity/integrity` (owner) |

Lists use `?page=&limit=` (max 100). Errors always look like
`{ "error": { "code": "validation", "message": "...", "fields": { ... } } }`.

## 9. Security checklist

- HTTPS only. **Helmet** security headers, and **CORS** allows only the app's own address.
- Every body and query is checked with **Zod**, and unknown fields are rejected. `express-mongo-sanitize`
  stops `$` operator tricks.
- Rate limits on login, codes, public donate and join forms. A honeypot field stops spam bots on
  public forms.
- Files: only PDF, JPG, PNG and WebP up to 10 MB. Files are stored privately and opened only through
  5-minute signed links.
- Secrets live only in Render environment variables. `.env` files are never committed.
- Logs never contain passwords, tokens or codes.
- Daily Atlas backups (an M0 snapshot plus a nightly `mongodump` to R2, keeping 30 days).
- Dependencies are checked weekly (GitHub Dependabot).
- Before launch, a checklist pass of the OWASP top 10 and a test that tries every route as every
  role.

## 10. Testing

- **Unit tests** cover money rules: dues generation, partial pledges, fund balances, reversals.
- **API tests** run Supertest against an in-memory MongoDB, one test file per module, and check the
  status, the data, **and the activity record** for every change.
- **Isolation tests** check that community A can never see or change community B.
- **Frontend:** the current 26 prototype tests keep running against the real API in a test
  environment.
- GitHub Actions runs everything on every push, and `main` only deploys if tests pass.

## 11. Build steps and rough timing

Estimates are for one developer working part time. Each step ends with something you can click
through on the demo.

| Step | What | Time |
| --- | --- | --- |
| 1 | `apps/api` skeleton, config, Mongo connection, tenant plugin, error format, CI, deploy "hello" to Render | 2–3 days |
| 2 | Users, memberships, password login, sessions, refresh, logout, rate limits, **login activity records** | 4–5 days |
| 3 | **Activity log core**: writer, transactions, hash chain, no-delete database user, viewer API | 3–4 days |
| 4 | Team: invites, roles, remove, reset links, email codes, Google sign-in, new-device emails | 4–5 days |
| 5 | Communities and settings, funds, appeals, logo upload to R2 | 3–4 days |
| 6 | Members, dues (monthly job), payments with approval and reversal | 5–6 days |
| 7 | Gifts, promises, expenses with receipts, notices, reports and CSV | 4–5 days |
| 8 | Connect the React app to the real API, add the **activity page** and "my logins" to the frontend | 4–5 days |
| 9 | Security pass, backups, isolation tests, load check | 2–3 days |
| 10 | Migrate Gunaighor from MySQL, check totals, run both sites in parallel for a month | 3–4 days, plus the month |

Total: about **6 to 8 weeks** of part-time work before Gunaighor runs on the new system.

## 12. Decisions still needed from you

1. **Who sees the activity page:** Owner and Admin only (recommended), or Treasurer too for money?
2. **Reasons:** make a reason required when editing or deleting money records? (Recommended: yes.)
3. **Two-person approval** for big amounts: on or off by default, and above what amount?
4. **Login history** kept for 1 year (recommended), or longer?
5. When should the MongoDB, Render, Google and email accounts be set up? (The developer needs them
   at step 1, 2 and 4.)
