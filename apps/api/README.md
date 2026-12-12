# CommunityHub API

Express 5 + MongoDB (Mongoose 9) + TypeScript. One backend serves every community; each record
carries a `communityId`, and a plugin refuses any query that forgets it.

Status: **steps 1 and 2 of 10** of [the backend plan](../../docs/BACKEND-PLAN.md): skeleton,
community isolation, logins, sessions and login activity records.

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
| POST | `/api/v1/communities/:slug/auth/login` | `{ phone or login, password }` → access token + refresh cookie |
| POST | `/api/v1/auth/refresh` | New access token, rotates the cookie (needs header `X-CommunityHub: 1`) |
| POST | `/api/v1/auth/logout` | Ends this browser's session (needs `X-CommunityHub: 1`) |
| GET | `/api/v1/auth/me` | Who am I, my role |
| GET | `/api/v1/auth/sessions` | My logged-in devices |
| DELETE | `/api/v1/auth/sessions/:id` | Log out one device |
| POST | `/api/v1/auth/sessions/revoke-others` | Log out all my other devices |
| GET | `/api/v1/auth/logins` | My login history (last 50), including failed tries |
| POST | `/api/v1/auth/password` | Change my password, logs out my other devices |

## First owner account

Until invites arrive (step 4), create the first owner from Render's **Shell** tab:

```bash
OWNER_PASSWORD='choose-a-strong-password' npm run create-owner -- \
  --slug gunaighor --name-en "Gunaighor Community Foundation" --name-bn "গুনাইঘর কমিউনিটি ফাউন্ডেশন" \
  --owner "Your Name" --phone 017XXXXXXXX
```

Errors always look like `{ "error": { "code", "message", "fields"? } }`.

## Folder map

- `src/config.ts`: checks every setting at start-up
- `src/app.ts`: middleware order (logging, Helmet, CORS, JSON limit, rate limit, routes, errors)
- `src/lib/tenantPlugin.ts`: community isolation
- `src/lib/errors.ts`: the one error format
- `src/middleware/tenant.ts`: `/communities/:slug` → `req.community`
- `src/models/`, `src/modules/<area>/routes.ts`

Deploys to Render from [`render.yaml`](../../render.yaml). See [docs/SETUP-HOSTING.md](../../docs/SETUP-HOSTING.md).
