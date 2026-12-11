# CommunityHub (frontend prototype)

A clickable React prototype of the universal community platform. It runs entirely in the browser
on sample data: a mock API (Mock Service Worker) answers the same `/api/v1` calls the real
Express API will answer later.

## Run it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev      # opens http://localhost:5173
npm test         # 10 tests: public site, roles, modules, dues and payments
npm run build    # production build in dist/
```

To open it on your phone on the same Wi-Fi: `npm run dev -- --host`, then visit the
"Network" address it prints.

## What to try

- `/` platform landing page, `/start` five-step setup wizard for a new community
- `/c/gunaighor` public site: home, contributions, finances, donate, contact (Bangla / English toggle)
- Sign in and pick a role:
  - **Admin**: dashboard, dues grid, approvals, members, expenses, reports, notices, settings
  - **Treasurer**: same without members and settings
  - **Member**: my dues ("I have paid" flow), digital member card with QR
- Settings: change colours, switch modules off, hide finances from the public, edit payment methods
- "Reset sample data" in the top bar puts everything back

Changes are saved in the browser (localStorage) so they survive a reload.

## Structure

```
src/
  api/          types, fetch client, React Query hooks
  mocks/        sample data, in-memory db, MSW handlers (replace with Express later)
  layouts/      public site layout, dashboard layout (sidebar on desktop, bottom bar on phone)
  pages/        platform/, public/, member/, admin/
  components/   UI kit, payment modal, chart, module switches
  lib/          formatting (Taka, Bangla digits), session and permissions, toast
  i18n.ts       Bangla and English text
  test/         Vitest + Testing Library tests
```

Money is stored in poisha (integers), as planned for the real database.

## Deploy a preview for free

Build, then upload `dist/` to Netlify, Vercel or Cloudflare Pages. Add a rewrite of all paths to
`/index.html` (the included `public/_redirects` does this on Netlify and Cloudflare Pages).
