# Campus Lost & Found Portal

A full-stack web application for Sai University where students report lost belongings, post items
they have found, search listings by keyword and campus location, and manage their own reports.

Built for the **Web Technology and Internet Programming** individual project
(B.Tech Computer Science, School of Computing and Data Science, Sai University).

- **Database:** Supabase (PostgreSQL)
- **Hosting:** Render (Node.js web service)
- **Status:** Complete. Authentication, reporting, search, claims, the user dashboard and the admin
  dashboard all work against the live database. Phase 1 is described in
  [`docs/PHASE-1.md`](docs/PHASE-1.md), Phase 2 (claims and admin) in
  [`docs/PHASE-2.md`](docs/PHASE-2.md).

---

## 1. What works right now

| Requirement | Where it lives | Status |
|---|---|---|
| Home page with recent items and search | `public/index.html`, `public/js/pages/home.js` | Done |
| Registration, login, logout, protected access | `src/controllers/authController.js`, `public/js/auth.js` | Done |
| Lost and found report form (name, category, description, location, date, image) | `public/report.html` | Done |
| Search by keyword, filter by category / location / type / status, sorting | `src/repositories/itemRepository.js`, `public/browse.html` | Done |
| User dashboard: view and manage personal listings | `public/dashboard.html` | Done |
| Claim management (submit / review / approve / reject) | `src/controllers/claimController.js`, dashboard tabs, item page | Done |
| Admin dashboard with statistics | `src/controllers/adminController.js`, `public/admin.html` | Done |
| 10+ sample records | `src/seed/seed.js` (14 listings) | Done |
| Postman test suite | `postman/Campus-Lost-and-Found.postman_collection.json` (55 requests) | Done |

## 2. Technology stack

| Layer | Choice |
|---|---|
| Frontend | HTML5, CSS3, JavaScript ES6 modules — no framework, no build step |
| Backend | Node.js 18+ and Express.js, layered as routes → controllers → repositories |
| Database | Supabase PostgreSQL, accessed with the `pg` driver and plain SQL |
| Authentication | JSON Web Tokens (Bearer) with bcrypt password hashing |
| Image storage | PostgreSQL `item_images` table (`bytea`) — no bucket, survives redeploys |
| API testing | Postman collection with assertions, plus an automated test suite |
| Hosting | Render (blueprint included: `render.yaml`) |
| Version control | Git and GitHub |

## 3. Project structure

```
campus-lost-and-found/
├── server.js                    # entry point: verify the database, start Express
├── render.yaml                  # Render blueprint (secrets are filled in the dashboard)
├── src/
│   ├── app.js                   # Express app: security, parsing, routes, static files, errors
│   ├── constants.js             # categories, locations, statuses shared by API and UI
│   ├── config/
│   │   ├── env.js               # reads and validates environment variables once
│   │   └── db.js                # PostgreSQL connection pool + query helper
│   ├── db/schema.sql            # tables, indexes, constraints and the item_stats view
│   ├── repositories/            # every SQL statement lives here
│   │   ├── userRepository.js
│   │   ├── itemRepository.js
│   │   ├── imageRepository.js
│   │   └── claimRepository.js
│   ├── controllers/             # request handling, validation, HTTP status codes
│   │   ├── authController.js
│   │   ├── itemController.js
│   │   ├── imageController.js
│   │   ├── claimController.js
│   │   └── adminController.js
│   ├── services/images.js       # stores and deletes item photos in PostgreSQL
│   ├── middleware/              # auth guards, image upload, error translation
│   ├── routes/                  # auth, items, meta, health
│   ├── utils/                   # ApiError, asyncHandler, validators
│   └── seed/seed.js             # demo accounts + 14 sample listings
├── public/                      # the frontend served by Express
│   ├── index.html               # home
│   ├── browse.html              # search + filters
│   ├── item.html                # item detail
│   ├── report.html              # create / edit a listing
│   ├── login.html, register.html
│   ├── dashboard.html           # user dashboard (listings, claims, profile)
│   ├── admin.html               # admin dashboard (stats, claims, moderation)
│   ├── css/styles.css           # design system + responsive layout
│   └── js/
│       ├── api.js               # fetch wrapper, token handling, typed errors
│       ├── auth.js              # session helpers, header rendering, route guards
│       ├── ui.js                # escaping, dates, badges, cards, toasts
│       └── pages/               # one module per page
├── scripts/
│   ├── db-init.js               # applies src/db/schema.sql
│   ├── api-test.js              # 148 end-to-end API checks against in-memory Postgres
│   └── smoke-test.js            # 23 route, validation and security checks
├── postman/                     # Postman collection with assertions
└── docs/
    ├── DEPLOYMENT.md            # Supabase + Render, step by step
    └── PHASE-1.md               # scope, data model, Phase 2 plan
```

## 4. Run it locally

**Prerequisites:** Node.js 18+ and a PostgreSQL database. The easiest is a free
[Supabase](https://supabase.com) project; a local `postgres` works too.

```bash
# 1. install dependencies
npm install

# 2. configure the environment
cp .env.example .env
#    then set DATABASE_URL and JWT_SECRET; item photos need no extra service

# 3. create the tables
npm run db:init

# 4. add demo accounts and 14 sample listings
npm run seed

# 5. start
npm start          # http://localhost:5000
# or with automatic restart:
npm run dev
```

Open <http://localhost:5000>. Check the database link with
<http://localhost:5000/api/health/db>.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@saiuniversity.edu` | `Admin@12345` |
| Student | `abhilesh@saiuniversity.edu` | `Student@12345` |
| Student | `riya@saiuniversity.edu` | `Student@12345` |

`npm run seed -- --reset` wipes users, items and claims first.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | **yes** | Supabase PostgreSQL connection string (pooler URI) |
| `JWT_SECRET` | **yes** | Secret used to sign tokens — `openssl rand -hex 32` |
| `PORT` | no | Port to listen on (Render sets it automatically) |
| `NODE_ENV` | no | `development` or `production` |
| `DB_SSL` | no | Force TLS on/off; auto-detected from the host |
| `JWT_EXPIRES_IN` | no | Token lifetime, default `7d` |
| `CORS_ORIGIN` | no | Comma-separated allowed browser origins |
| `PG_POOL_MAX` | no | PostgreSQL pool size, default `10` |
| `TRUST_PROXY_HOPS` | no | Reverse proxies in front of the app; `1` on Render, `0` locally |
| `APP_TIMEZONE` | no | Timezone for "today" when validating dates, default `Asia/Kolkata` |
| `MAX_UPLOAD_MB` | no | Maximum image size, default `2` |

## 5. Deploy

Full walkthrough: **[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)**.

Short version:

1. Create a Supabase project, run `src/db/schema.sql` in the SQL editor.
2. On Render, choose **New + → Blueprint** and pick this repository; `render.yaml`
   defines the service and asks for the two secrets (`DATABASE_URL`, `JWT_SECRET`).
3. Run `npm run seed` once against the production database.
4. Confirm `/api/health/db` reports `database: up`.

Item photos need no extra service: they are stored in the database.

## 6. API reference

Base URL: `https://<your-app>.onrender.com/api`

### System

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Liveness — never touches the database |
| GET | `/health/db` | Readiness — 200 when PostgreSQL answers, 503 when not |
| GET | `/meta/options` | Categories, locations, statuses and sort options for the UI |

### Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Create an account, returns a token |
| POST | `/auth/login` | Public | Sign in, returns a token |
| POST | `/auth/logout` | Public | Explicit logout (client discards the token) |
| GET | `/auth/me` | Private | Current user's profile |
| PATCH | `/auth/me` | Private | Update name, department or phone |

### Listings

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/items` | Public | Paginated list with search, filters and sorting |
| GET | `/items/mine` | Private | The caller's own listings |
| GET | `/items/:id` | Public | One listing, increments its view count |
| GET | `/images/:id` | Public | The photo stored for a listing |
| POST | `/items` | Private | Create a listing (JSON or multipart with `image`) |
| PATCH | `/items/:id` | Owner or admin | Update fields |
| DELETE | `/items/:id` | Owner or admin | Delete the listing and its image |
| POST | `/items/:id/claims` | Signed in | Claim a found item |

### Claims

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/items/:id/claims` | Signed in | Claim a found item (not your own) |
| GET | `/claims/mine` | Private | Claims you submitted |
| GET | `/claims/received` | Private | Claims on your listings |
| PATCH | `/claims/:id` | Listing owner or admin | Approve or reject a claim |

Approving a claim marks the item as `claimed` and rejects the competing claims, all in one
transaction.

### Admin

Every route requires a signed-in account with `role = 'admin'`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/admin/stats` | Totals, 14-day trend, category and location breakdowns, claims by status |
| GET | `/admin/items` | Every listing with filters and pagination |
| PATCH | `/admin/items/:id` | Change a listing's status |
| GET | `/admin/claims` | Every claim, optionally `?status=pending` |

### Query parameters for `GET /items`

| Parameter | Example | Notes |
|---|---|---|
| `q` | `charger` | Case-insensitive match on title, description and exact spot |
| `category` | `Electronics` | Must be one of the values in `src/constants.js` |
| `location` | `Central Library` | Campus building |
| `type` | `lost` / `found` | |
| `status` | `open` / `claimed` / `returned` / `closed` | |
| `from`, `to` | `2026-11-01` | Date range on the lost/found date |
| `sort` | `newest`, `oldest`, `date_desc`, `date_asc`, `title_asc` | `date_*` is the custom feature |
| `page`, `limit` | `2`, `12` | `limit` is capped at 50 |

Unknown filter values are ignored rather than rejected, so a stale bookmark
still renders results.

### Response shape

```json
{ "success": true,  "message": "...", "data": { } }
{ "success": false, "message": "...", "errors": { "field": "reason" } }
```

### Example

```bash
TOKEN=$(curl -s -X POST https://your-app.onrender.com/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"abhilesh@saiuniversity.edu","password":"Student@12345"}' | jq -r '.data.token')

curl -X POST https://your-app.onrender.com/api/items \
  -H "Authorization: Bearer $TOKEN" \
  -F 'title=Black Dell Charger' \
  -F 'description=65W charger with a white sticker on the brick.' \
  -F 'category=Electronics' \
  -F 'location=Central Library' \
  -F 'type=found' \
  -F 'dateLostOrFound=2026-11-20' \
  -F 'image=@charger.jpg'
```

## 7. Database design

Four tables, defined in [`src/db/schema.sql`](src/db/schema.sql):

**`users`** — `id` (uuid), `name`, `email` (unique, case-insensitive index on `lower(email)`),
`password_hash`, `role` (`user` / `admin`), `department`, `phone`, `is_active`, timestamps.

**`items`** — `id`, `owner_id` → users (cascade delete), `title`, `description`, `category`,
`location`, `location_detail`, `type` (`lost` / `found`), `date_lost_or_found`, `status`
(`open` / `claimed` / `returned` / `closed`), `image_url`, `contact_info`, `views`, timestamps.
Indexes on `(type, status, created_at desc)`, `category`, `location`, `owner_id` and
`date_lost_or_found`.

**`item_images`** — `id`, `item_id` → items (cascade delete), `mime_type`, `byte_size`,
`data` (`bytea`), timestamps. Photos live here rather than on disk, because a deployed
container's filesystem is wiped on every redeploy. The blob sits in its own table so listing
queries never drag image bytes along with them. The application caps uploads at `MAX_UPLOAD_MB`
(2 MB by default) and the column allows up to 5 MB of headroom; photos are served from
`GET /api/images/:id` with a one-year immutable cache header.

**`claims`** — `id`, `item_id`, `claimant_id`, `message`, `proof`, `status`
(`pending` / `approved` / `rejected`), reviewer fields, timestamps, with a unique constraint on
`(item_id, claimant_id)` so one person cannot claim the same item twice. The workflow ships in Phase 2.

Constraints are enforced at both layers, though not identically: the database enforces lengths,
enums, foreign keys and uniqueness for every column, while the *allowed values* of `category` and
`location` and the "no future dates" rule are enforced by the application only, because they come
from `src/constants.js` and would otherwise need a migration every time the list changes.

Row Level Security is intentionally not used: the API connects as the database owner and authorises
every request in Express, so RLS would add a second, redundant layer. If you ever expose Supabase's
REST API directly to the browser, enable RLS and write policies for it.

## 8. Custom feature

**Sorting by the date an item was lost or found** (`sort=date_desc` / `sort=date_asc`).
Every other sort orders by when a listing was *posted*; this one orders by the event itself, which is
what someone hunting for their wallet actually cares about. It is a whitelisted entry in the sort map
in `src/repositories/itemRepository.js`, so no caller can inject an arbitrary `ORDER BY`, and it is
exposed in the browse page's "Sort by" dropdown.

## 9. Security measures

- Passwords hashed with bcrypt (10 salt rounds); `password_hash` is never selected into an API response.
- JWT Bearer auth with a 7-day expiry; every protected route re-reads the user from the database, so a deleted or deactivated account is rejected at once. Logging out bumps a per-user token version, which revokes every token issued before it.
- Item photos and listings are written in one transaction, so a failed upload cannot leave a half-created listing behind.
- Owner-or-admin authorization on update and delete; the admin role cannot be self-assigned through registration.
- Rate limiting on `/api/auth/*` (30 requests per 15 minutes per IP) and on listing creation (30 per hour).
- Every SQL statement is parameterised (`$1`, `$2`, …); sort and filter values are whitelisted with `hasOwnProperty` checks, so neither user input nor the prototype chain can reach an `ORDER BY` clause.
- Cross-origin requests are refused unless the origin is the app's own or listed in `CORS_ORIGIN`; same-origin requests are always allowed, because browsers send an `Origin` header on every non-GET call.
- Date-range filters are validated before reaching PostgreSQL, so a malformed `from`/`to` returns 400 rather than a database error.
- Uploads restricted to JPEG/PNG/WEBP/GIF and capped at 2 MB; the content type is checked on upload, re-checked by a database constraint, and the bytes are stored with a generated id rather than a user-supplied filename.
- Helmet security headers with an explicit Content-Security-Policy (no inline scripts or styles).
- Login failures return one generic message, so the endpoint cannot be used to enumerate accounts.
- Central error handler: database error codes are translated to safe messages and stack traces never reach production responses.

## 10. Testing

```bash
npm run test:api   # 148 end-to-end API checks
npm run smoke      # 23 route, validation and security checks
```

`npm run test:api` boots the real Express app against an **in-memory PostgreSQL** (`pg-mem`),
applies `src/db/schema.sql`, and runs the complete flow: registration, duplicate email, login
success and failure, profile update, listing creation with full validation, keyword search, every
filter, date and title sorting, pagination, view counting, owner updates, cross-user 403s, admin
override, deletion and 404s. It also covers the photo pipeline: upload, byte-exact
retrieval, content-type preservation, rejection of non-image files, replacement,
and cleanup on replace and delete. It needs no database server, so it also runs in CI.

`npm run smoke` checks the app without touching the database at all: every page and asset is
served, security headers are present, validation returns 400 with field errors, malformed JSON is
handled, and every protected route returns 401 without a token.

For the manual demonstration, import
`postman/Campus-Lost-and-Found.postman_collection.json` into Postman, set `baseUrl`, run
**Login (success)** once to capture the token, then run the collection — 55 requests with assertions, self-contained and re-runnable. The admin
group needs an admin account: put its email and password in the `adminEmail` and `adminPassword`
variables.

## 11. AI assistance disclosure

As required by the project brief, AI assistance was used for scaffolding, boilerplate and
documentation drafting. The code is written to be read and explained: SQL is isolated in `src/repositories/`, the layering
(routes → controllers → repositories → database) means any request can be traced end to end, and
`docs/PHASE-1.md` and `docs/PHASE-2.md` describe the design decisions that are not obvious from the
code alone.
