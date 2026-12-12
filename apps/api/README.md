# CommunityHub API

Express 5 + MongoDB (Mongoose 9) + TypeScript. One backend serves every community; each record
carries a `communityId`, and a plugin refuses any query that forgets it.

Status: **step 1 of 10** of [the backend plan](../../docs/BACKEND-PLAN.md): skeleton, settings
check, database connection, community isolation, error format, security headers, health check.

## Run it on your computer

```bash
cd apps/api
cp .env.example .env      # then fill in MONGODB_URI and the two secrets
npm install
npm run dev               # http://localhost:4000/api/v1/health
npm test                  # database tests run only when TEST_MONGODB_URI is set
```

## Addresses so far

| Method | Address | What |
| --- | --- | --- |
| GET | `/api/v1/health` | `{ ok, db, version }`, 503 while the database is down |
| GET | `/api/v1/communities/:slug/public` | A community's public name, tagline and colours |

Errors always look like `{ "error": { "code", "message", "fields"? } }`.

## Folder map

- `src/config.ts`: checks every setting at start-up
- `src/app.ts`: middleware order (logging, Helmet, CORS, JSON limit, rate limit, routes, errors)
- `src/lib/tenantPlugin.ts`: community isolation
- `src/lib/errors.ts`: the one error format
- `src/middleware/tenant.ts`: `/communities/:slug` → `req.community`
- `src/models/`, `src/modules/<area>/routes.ts`

Deploys to Render from [`render.yaml`](../../render.yaml). See [docs/SETUP-HOSTING.md](../../docs/SETUP-HOSTING.md).
