# Optional extras: Google sign-in, reset emails, receipt storage, custom domains

Everything here is **free** and **optional**. The site works without any of it. Each feature turns
on by itself as soon as its keys are added on Render (Render → communityhub-api → Environment →
Add environment variable → Save, then it redeploys). Never paste keys into chat.

## 1. Approving new communities

Anyone can now create a community at `/start`. The person who creates it becomes its owner and can
set it up straight away, but visitors see "waiting for approval" until a CommunityHub admin approves it.

- You (the Gunaighor owner) are the CommunityHub admin. Log in to Gunaighor, then open
  **Dashboard → CommunityHub admin** to approve, reject, close or reopen communities.
- To skip approval and let new communities go live at once, add `AUTO_APPROVE_COMMUNITIES` = `1`.
- To make another community's owner an admin too, run the workflow
  **Actions → Make the community owner a CommunityHub administrator** with that community's address.

## 2. Sign in with Google (free)

1. Open <https://console.cloud.google.com/>, create a project (any name, e.g. CommunityHub).
2. Go to **Google Auth Platform** (or "APIs & Services → OAuth consent screen"), fill in the app
   name and your email, audience **External**, and publish it.
3. Go to **Clients** (or "Credentials") → **Create client** → type **Web application**.
4. Under **Authorized JavaScript origins** add `https://communityhub-lilac.vercel.app`
   (and any custom domain you add later). No redirect URI is needed.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`; it is not a secret).
6. On Render add `GOOGLE_CLIENT_ID` = that Client ID.

The login page then shows a Google button. It works for anyone whose CommunityHub account has the
same email as their Google account: each person adds it under **My account**.

## 3. Password-reset codes by email (Brevo, free: 300 emails a day)

1. Sign up at <https://www.brevo.com/> (free plan).
2. **Senders, domains & dedicated IPs → Senders → Add a sender**, use an address you can open
   (e.g. your Gmail) and confirm the email Brevo sends you.
3. **SMTP & API → API keys → Generate a new API key**. Copy it.
4. On Render add:
   - `BREVO_API_KEY` = the key
   - `MAIL_FROM` = the sender address you confirmed
   - `MAIL_FROM_NAME` = `CommunityHub` (optional)

"Forgot password" then sends a 6-digit code (works for 15 minutes, 5 tries). Without these keys the
page tells people to ask an admin for a reset link, as it does today.

## 4. Receipt storage on Cloudflare R2 (free up to 10 GB)

Not needed yet: receipts are kept in the database, and Atlas's free 512 MB holds a few hundred PDFs.
Move to R2 when the database gets near 400 MB (Atlas → Cluster → Metrics shows the size). Cloudflare
asks for a card to switch R2 on, but it stays free under 10 GB.

1. Cloudflare dashboard → **R2** → **Create bucket**, e.g. `communityhub-receipts` (keep it private).
2. **R2 → Manage API tokens → Create API token**, permission **Object Read & Write**, only that bucket.
3. On Render add `R2_ACCOUNT_ID` (shown on the R2 page), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   and `R2_BUCKET`.

New receipts then go to R2. Old receipts stay in the database and keep working.

## 5. A community's own web address (e.g. gunaighor.org)

1. Buy the domain anywhere (Namecheap, a local BD registrar, …).
2. **Vercel → communityhub project → Settings → Domains → Add**, type the domain, and set the DNS
   records Vercel shows at your registrar. Wait until Vercel says "Valid configuration".
3. On Render, add the new address to `APP_URL`, separated by a comma:
   `https://communityhub-lilac.vercel.app,https://gunaighor.org` (logins need this).
4. In **Dashboard → CommunityHub admin**, click **Custom web addresses** on that community and add
   `gunaighor.org`. Opening the domain then shows that community.
5. If Google sign-in is on, add the domain to the Google client's JavaScript origins too.
