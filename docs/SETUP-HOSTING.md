# Setting up the free backend hosting (step by step)

You do these steps yourself. They need your own accounts, and the passwords and keys should never
be pasted into a chat or into the code. It takes about 20 minutes. Everything here is free.

## Part 1. MongoDB Atlas (the database)

1. Go to <https://www.mongodb.com/cloud/atlas/register> and sign up (Google sign-in is fine).
2. When asked to deploy a cluster, choose **M0 (Free)**, provider **AWS**, region **Mumbai
   (ap-south-1)** or **Singapore**. Name it `communityhub`. Click **Create**.
3. **Database user:** Atlas asks you to create one. Username `communityhub-api`. Click **Autogenerate
   password**, then **copy the password somewhere safe** (a password manager). Click **Create user**.
4. **Network access:** go to *Security → Network Access → Add IP Address → Allow access from
   anywhere* (`0.0.0.0/0`). This is needed because Render's free servers don't have a fixed address.
   The database password still protects it.
5. **Connection string:** go to *Database → Connect → Drivers*. Copy the string. It looks like
   `mongodb+srv://communityhub-api:<db_password>@communityhub.xxxxx.mongodb.net/?retryWrites=true&w=majority`.
   - Replace `<db_password>` with the password from step 3.
   - Add the database name `communityhub` after `.net/`, like `....mongodb.net/communityhub?retryWrites=true&w=majority`.
   - Keep this full string private. You'll paste it into Render in Part 2.

## Part 1b. Test steps 2 and 3 on your Atlas database (no Render needed)

This runs all the login and activity log tests on your own cluster, using a separate database
called `communityhub_test` that is deleted afterwards. Your real data is never touched.

1. Open <https://github.com/mehadishameem/communityhub/settings/secrets/actions> and click
   **New repository secret**.
2. Name: `ATLAS_MONGODB_URI`. Secret: the full connection string from Part 1, step 5. Click
   **Add secret**. GitHub hides it, and it never appears in the logs.
3. Open <https://github.com/mehadishameem/communityhub/actions/workflows/atlas-test.yml> and click
   **Run workflow → Run workflow**.
4. After 2 to 5 minutes it shows a green tick. A red cross means something failed. The
   **Check the connection** step says why in plain words (wrong password, or Network Access).

## Part 2. Render (runs the API)

1. Go to <https://dashboard.render.com/register> and sign up **with GitHub**. Allow Render to see the
   `mehadishameem/communityhub` repository.
2. Click **New → Blueprint**, pick the `communityhub` repository, and click **Connect**. Render reads
   `render.yaml` and shows one service: **communityhub-api** (Free).
3. It asks for two values:
   - **MONGODB_URI:** paste the full connection string from Part 1, step 5.
   - **APP_URL:** your Vercel address, for example `https://communityhub-xxxx.vercel.app` (no slash
     at the end). You'll find it under Domains on the Vercel project page.

   `JWT_SECRET` and `AUDIT_HASH_SECRET` are created automatically.
4. Click **Apply**. The first build takes 3 to 5 minutes.
5. When it says **Live**, open `https://communityhub-api.onrender.com/api/v1/health` (Render shows the
   exact address at the top of the service page). You should see `{"ok":true,"db":"connected",...}`.
6. Send the API address (not any password) back in the chat.

**If it fails:**
- Open the service's **Logs**. The API prints a plain message such as `could not start: Invalid
  settings ... MONGODB_URI`.
- `bad auth` means the password in the connection string is wrong.
- A timeout usually means Part 1, step 4 was skipped.

**Free plan note:** the server sleeps after about 15 minutes without visitors. The next visit wakes
it, which takes up to a minute. That's fine for testing. The Starter plan (about US$7 a month) keeps
it awake.

## Later steps (not needed yet)

These are needed at backend step 4 and after. The developer will ask when it's time.

- **Google sign-in:** create an OAuth client ID in Google Cloud Console.
- **Email:** a free Brevo or Resend account with a verified sender.
- **Cloudflare R2:** a private bucket for receipts and logos.
