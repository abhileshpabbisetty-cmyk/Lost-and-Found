# Phase 1 — scope, API and what comes next

## What Phase 1 delivers

Phase 1 is the working foundation of the Campus Lost and Found Portal: everything needed to
register, log in, post a listing, find it again, and manage it.

**Backend**

- Express application with a layered structure (routes → controllers → repositories).
- Supabase PostgreSQL, with the schema, constraints and indexes defined in `src/db/schema.sql`.
- Four tables: `users`, `items`, `item_images`, `claims` (the claim table exists; its workflow is Phase 2).
- JWT authentication with bcrypt hashing, protected routes, owner/admin authorization and rate limiting.
- REST API for auth and listings, with a single JSON error shape and a central error handler.
- Image upload through multer (type and size checked), stored in the `item_images` table and
  served from `GET /api/images/:id`.
- Seed script: 3 demo accounts and 14 realistic sample listings.

**Frontend**

- Seven responsive pages built with semantic HTML5 and a shared design system.
- JavaScript ES6 modules: `api.js` (fetch + token), `auth.js` (session + guards), `ui.js` (rendering helpers), one module per page.
- Client-side validation mirroring the server rules, with field-level error messages.
- Accessible markup: skip link, labelled form controls, `aria-live` regions, visible focus states, keyboard-friendly menus.
- Loading skeletons, empty states and toasts.

**Supporting material**

- 55-request Postman collection with automated assertions, self-contained and re-runnable.
- End-to-end API test: 148 checks against an in-memory PostgreSQL, no server required.
- Smoke test covering 23 route, validation and security checks.
- Render blueprint (`render.yaml`) and a step-by-step deployment guide.
- This document and the project README.

## What Phase 2 adds (now built — see PHASE-2.md)

1. **Claim management** — `POST /api/items/:id/claims`, `GET /api/claims/mine`,
   `GET /api/claims/received`, `PATCH /api/claims/:id` (approve/reject). Approving a claim moves the
   item to `claimed`; the UI gets a claim form on the item page and a claims tab on the dashboard.
2. **Admin dashboard** — listing and claim moderation, item status control, and statistics
   (totals by type, category and location, plus a 30-day trend chart).
3. **Dashboard charts** — a small hand-drawn SVG or canvas chart, no external library, so it stays
   inside the Content-Security-Policy.
4. **Duplicate-item alerts** — when a new listing is posted, look for a likely counterpart of the
   opposite type in the same category and location within a date window, and show "possible match".
5. **Deployment** — done in Phase 1: Supabase + Render. Phase 2 adds the live URL to the README
   and the screenshots to the report.
6. **Project report** — written in the prescribed Sai University format, with screenshots.

## Data model

Defined in `src/db/schema.sql`. Constraints are enforced by the database as well as the API.

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | primary key, `gen_random_uuid()` |
| `name` | text | `check (char_length(name) between 2 and 60)` |
| `email` | text | unique index on `lower(email)` |
| `password_hash` | text | bcrypt, never returned by the API |
| `role` | text | `user` or `admin`, defaults to `user` |
| `department`, `phone` | text | optional profile fields |
| `is_active` | boolean | deactivated accounts cannot log in |
| `created_at`, `updated_at` | timestamptz | |

### `items`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | primary key |
| `owner_id` | uuid | → `users(id)`, `on delete cascade` |
| `title` | text | 3–100 characters |
| `description` | text | 10–1000 characters |
| `category` | text | one of 11 values in `src/constants.js` |
| `location` | text | one of 12 campus buildings |
| `location_detail` | text | optional exact spot |
| `type` | text | `lost` or `found` |
| `date_lost_or_found` | date | cannot be in the future |
| `status` | text | `open`, `claimed`, `returned`, `closed` |
| `image_url` | text | `/api/images/<id>`, served from the `item_images` table |
| `contact_info` | text | optional handover note |
| `views` | integer | incremented on each detail view |

Indexes: `(type, status, created_at desc)`, `category`, `location`, `owner_id`, `date_lost_or_found`.

### `item_images`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | primary key, used in the public URL |
| `item_id` | uuid | → `items(id)`, `on delete cascade` |
| `mime_type` | text | restricted to jpeg/png/webp/gif |
| `byte_size` | integer | `check (byte_size between 1 and 5242880)` |
| `data` | bytea | the image bytes |

Photos are kept in the database because a deployed container's filesystem is wiped on every
redeploy. Keeping the blob in its own table means listing queries never fetch it.

### `claims` (Phase 2 workflow)

| Column | Type | Notes |
|---|---|---|
| `item_id` | uuid | → `items(id)`, cascade delete |
| `claimant_id` | uuid | → `users(id)`, cascade delete |
| `message` | text | 10–500 characters, why the item is theirs |
| `proof` | text | optional description of proof |
| `status` | text | `pending`, `approved`, `rejected` |
| `reviewed_by`, `reviewed_at`, `review_note` | | filled when a reviewer acts |

`unique (item_id, claimant_id)` prevents duplicate claims on the same item.

### `item_stats` view

A one-row summary (lost, found, returned and total counts) used by the Phase 2 admin dashboard, so
the dashboard does not have to aggregate in JavaScript.

## Conventions worth knowing before extending the code

- **Errors**: throw `ApiError.badRequest(...)` / `notFound(...)` / `forbidden(...)` from a controller;
  `errorHandler` turns it into JSON, including translations for PostgreSQL error codes
  (`23505` → 409, `23503`/`23514`/`22P02` → 400). Wrap async handlers in `asyncHandler` so
  rejections reach it.
- **SQL**: every statement lives in `src/repositories/` and uses `$1` placeholders. Controllers never
  build SQL; repositories never touch `req`/`res`.
- **Responses**: successful responses are `{ success, message, data }`; errors are
  `{ success: false, message, errors? }`. A few success responses omit `message` (for example the
  list endpoints). The frontend's `apiFetch` unwraps `data` and throws an `ApiError` carrying
  `status` and field `details` on failure.
- **Vocabulary**: add a category or campus building in `src/constants.js` only — the API, validation
  and both frontend dropdowns read from `/api/meta/options`.
- **Authorization**: `protect` for "must be logged in", `optionalAuth` when a public route shows
  extra detail to signed-in users (the item list reveals owner contact details only to signed-in
  callers), and `restrictTo('admin')` for role checks — wired up but not yet attached to a route,
  because the admin endpoints arrive with the admin dashboard in Phase 2.
