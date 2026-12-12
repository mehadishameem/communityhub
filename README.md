# CommunityHub

Open-source platform for communities to manage members, monthly dues, donations, expenses and
transparent reports. Built with MongoDB, Express, React and Node.js, in Bangla and English.

Any community (a village foundation, mosque committee, club or alumni group) can sign up, choose
the modules it needs, set its own name, colours, language and payment methods, and run its money
and members in the open.

## Status

**Phase 0: frontend prototype.** The React app in [`apps/web`](apps/web) runs on sample data
through a mock API, so the design can be tested before the backend is built.

| Folder | What | Status |
| --- | --- | --- |
| `apps/web` | React 19 + Vite + Tailwind CSS, React Query, i18next (Bangla, English) | Prototype |
| `apps/api` | Express 5 + MongoDB API | Step 1 of 10 done (skeleton). See [docs/BACKEND-PLAN.md](docs/BACKEND-PLAN.md) |
| `packages/shared` | Shared types and validation schemas | Planned |

## Quick start

```bash
cd apps/web
npm install
npm run dev     # http://localhost:5173
npm test
```

See [`apps/web/README.md`](apps/web/README.md) for what to try, and [`docs/PROGRESS.md`](docs/PROGRESS.md) for everything built so far, decisions and next steps.

## Roadmap

0. Frontend prototype on mock data, approved design
1. Express API, auth, tenant isolation; migrate the existing PHP foundation's data
2. Open sign-up for other communities: setup wizard, custom roles, notices
3. Online payments (bKash, SSLCommerz), SMS reminders, events and projects
