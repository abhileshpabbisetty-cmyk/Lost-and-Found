# Deploying: Supabase + Render

The app is a normal Node.js web service, so it runs anywhere. This guide uses
**Supabase** for PostgreSQL and **Render** to host the server.

You need: a GitHub account with this repository pushed, a Supabase account and a
Render account. Both have free tiers.

There is no object-storage bucket to create: item photos are stored in PostgreSQL
itself (the `item_images` table), so they survive redeploys.

---

## Step 1 — Create the Supabase project

1. Go to <https://supabase.com/dashboard> and click **New project**.
2. Name it `campus-lost-and-found`, choose a database password (letters and
   numbers only avoids URL-encoding problems later) and pick the region closest
   to your users — for India, `Mumbai / ap-south-1`.
3. Wait for provisioning to finish (about two minutes). Keep the password safe;
   the dashboard will not show it again.

## Step 2 — Copy the connection string

**Project Settings → Database → Connection string → URI**, then switch the
dropdown from **Direct connection** to **Connection pooling** (or **Session
pooler**).

Use the pooler, not the direct host. On newer Supabase projects the direct host
(`db.<ref>.supabase.co`) is IPv6-only, which fails on many networks with
`getaddrinfo ENOTFOUND`, and a long-running server would exhaust the direct
connection limit anyway.

The string looks like:

```
postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
```

Replace `[YOUR-PASSWORD]` — including the brackets — with your real password. If
the password contains `@ # / : ?`, URL-encode it (`@` → `%40`, `#` → `%23`).

## Step 3 — Create the tables

**SQL Editor → New query**, paste the whole contents of
[`src/db/schema.sql`](../src/db/schema.sql) and click **Run**. It creates
`users`, `items`, `claims`, `item_images`, their indexes and the `item_stats`
view. Running it twice is safe.

> Alternative: with `DATABASE_URL` set locally, `npm run db:init` does the same
> thing from your terminal.

## Step 4 — Deploy on Render

1. Push this repository to GitHub.
2. In Render: **New + → Blueprint**, pick the repository. Render reads
   `render.yaml` and creates the service.
3. Fill in the two secrets it asks for:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | the pooling URI from step 2 |
   | `JWT_SECRET` | output of `openssl rand -hex 32` |

4. Click **Apply**. The first build takes a couple of minutes.

Without the Blueprint, the manual equivalent is: **New + → Web Service**, build
command `npm install`, start command `npm start`, health check path
`/api/health`, then add the same two environment variables.

## Step 5 — Create the admin account and sample data

The seed script deliberately refuses to run with `NODE_ENV=production`, because
its demo passwords are published in this repository. Create the admin account
with a password only you know:

```bash
ADMIN_EMAIL=admin@saiuniversity.edu ADMIN_PASSWORD='choose-a-long-password' npm run admin:password
```

Run it from your machine with the production `DATABASE_URL` in `.env`, or from
Render's **Shell**.

If you also want the 14 sample listings for the demonstration, run the seed from
your machine while `NODE_ENV` is unset (it is a development run that happens to
point at the production database):

```bash
npm run seed
```

Either way the script is idempotent: running it twice will not duplicate
anything. To rotate the admin password later, run `npm run admin:password`
again — it also invalidates every existing token for that account.

## Step 6 — Verify

On your deployed URL:

- `/api/health` → `{"success":true,...}` — the service is alive.
- `/api/health/db` → `{"success":true,"data":{"database":"up"}}` — PostgreSQL is reachable.
- `/` → the home page with the seeded listings.
- Log in with `admin@saiuniversity.edu` / `Admin@12345`, then post one listing
  **with a photo** and confirm it renders. That proves the image path end to end.

---

## Things that bite people

| Symptom | Cause and fix |
|---|---|
| `getaddrinfo ENOTFOUND db.<ref>.supabase.co` | You copied the direct connection string; switch to the pooler (step 2). |
| `Database unavailable` on `/api/health/db` | `DATABASE_URL` still contains `[YOUR-PASSWORD]`, or the password needs URL-encoding. |
| `password authentication failed` | Wrong password, or the username is missing the `.project-ref` suffix the pooler requires. |
| `self-signed certificate in certificate chain` | Set `DB_SSL=true` (already set by `render.yaml`). |
| `relation "users" does not exist` | Step 3 did not run against this database. |
| Upload fails with `request entity too large` | The image is over `MAX_UPLOAD_MB` (default 2 MB). |
| Rate limiting triggers for everyone at once | `TRUST_PROXY_HOPS` is 0 behind a proxy, so all traffic looks like one IP. `render.yaml` sets it to 1. |
| First request after idle takes ~30 s | Expected on Render's free plan: the service sleeps after 15 minutes of inactivity. |
| Seeded images are missing | The 14 sample listings have no photos by design; photos start with the first upload. |

## Why photos live in the database

Render's filesystem is ephemeral — anything written to `public/uploads` is gone
after the next deploy. Storing the image bytes in `item_images` keeps them
attached to the listing wherever it runs, at the cost of a slightly larger
database. The upload is capped at 2 MB per image, and photos are served from
`GET /api/images/:id` with a one-year immutable cache header.

If the project ever outgrows that, the swap is contained in
`src/services/images.js`: replace it with an S3/Supabase Storage uploader and the
rest of the app is unchanged.

## Production checklist

- [ ] `NODE_ENV=production` and a random `JWT_SECRET` (never the example value)
- [ ] `DATABASE_URL` uses the pooler and the password is URL-encoded
- [ ] `.env` is **not** committed (it is in `.gitignore`)
- [ ] `/api/health/db` returns `database: up`
- [ ] Admin account created with `npm run admin:password`, not the seeded demo password
- [ ] Sample data loaded, admin login works
- [ ] One listing with a photo posted and displaying correctly
