# Deploying: Supabase + Render

The app is a normal Node.js web service, so it runs anywhere. This guide uses
**Supabase** for PostgreSQL and image storage and **Render** to host the server.

You need: a GitHub account with this repository pushed, a Supabase account and a
Render account. Both have free tiers.

---

## Step 1 — Create the Supabase project

1. Go to <https://supabase.com/dashboard> and click **New project**.
2. Name it `campus-lost-and-found`, choose a strong database password and pick the
   region closest to your users (for India, `Mumbai / ap-south-1`).
3. Wait for the project to finish provisioning (about two minutes).

## Step 2 — Create the tables

Open **SQL Editor → New query**, paste the whole contents of
[`src/db/schema.sql`](../src/db/schema.sql) and click **Run**.

You should see `Success. No rows returned`. The script creates `users`, `items`,
`claims`, their indexes and the `item_stats` view. It is safe to run again.

> Alternative: from your machine, put the connection string in `.env` and run
> `npm run db:init`.

## Step 3 — Create the image bucket

1. Go to **Storage → New bucket**.
2. Name it exactly `item-images` and switch **Public bucket** on.
3. Save.

Uploads are performed by the server with the service role key, so no extra
storage policy is required. The bucket must be public so the `<img>` tags can
load the returned URLs.

## Step 4 — Copy the connection details

**Project Settings → Database → Connection string → URI**, and copy the
**Connection pooling** version (port `6543`). It looks like:

```
postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
```

Replace `[YOUR-PASSWORD]` with the database password from step 1.

Also copy, from **Project Settings → API**:

- **Project URL** → `SUPABASE_URL`
- **service_role** secret key → `SUPABASE_SERVICE_ROLE_KEY`

> The service role key bypasses row-level security. It belongs only in server
> environment variables. Never put it in the frontend, the repository or a
> screenshot.

## Step 5 — Deploy on Render

1. Push this repository to GitHub.
2. In Render: **New + → Blueprint**, pick the repository. Render finds
   `render.yaml` and creates the service.
3. Paste the values for the four secrets it asks for:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | the pooling URI from step 4 |
   | `JWT_SECRET` | output of `openssl rand -hex 32` |
   | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | the service role key |

4. Click **Apply**. The first build takes a couple of minutes.

Without the Blueprint, the manual equivalent is: **New + → Web Service**, build
command `npm install`, start command `npm start`, health check path `/api/health`,
then add the same environment variables.

## Step 6 — Seed the demo data

The database is empty after deployment, so add the demo accounts and the 14
sample listings once. Either:

- **From your machine** (simplest): create `.env` with the production
  `DATABASE_URL` and run `npm run seed`; or
- **From Render**: open the service → **Shell** → `npm run seed`.

Both are idempotent, so running them twice will not duplicate anything.

## Step 7 — Verify

Open these on your deployed URL:

- `/api/health` → `{"success":true,...}` — the service is alive.
- `/api/health/db` → `{"success":true,"data":{"database":"up"}}` — PostgreSQL is reachable.
- `/` → the home page with the seeded listings.
- Log in with `admin@saiuniversity.edu` / `Admin@12345`.

---

## Things that bite people

| Symptom | Cause and fix |
|---|---|
| `Database unavailable` on `/api/health/db` | `DATABASE_URL` still contains `[YOUR-PASSWORD]`, or the password has characters that need URL-encoding (`@` → `%40`, `#` → `%23`). |
| `self-signed certificate in certificate chain` | Set `DB_SSL=true` (already set by `render.yaml`). |
| Images upload locally but disappear after a redeploy | `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing, so the app fell back to the container's disk, which Render wipes. |
| `password authentication failed` | Wrong database password, or you copied the direct `:5432` string while the project requires the pooler. |
| First request after idle takes ~30 s | Expected on Render's free plan: the service sleeps after 15 minutes of inactivity. |
| Seeded images are missing | The 14 sample listings have no photos by design; uploads start with the first listing a user creates. |

## Production checklist

- [ ] `NODE_ENV=production` and a random `JWT_SECRET` (never the example value)
- [ ] `DATABASE_URL` uses the pooler and the password is URL-encoded
- [ ] `item-images` bucket exists and is public
- [ ] `.env` is **not** committed (it is in `.gitignore`)
- [ ] `/api/health/db` returns `database: up`
- [ ] Seed data loaded, admin login works
