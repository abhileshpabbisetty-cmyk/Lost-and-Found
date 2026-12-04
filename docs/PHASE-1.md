# Phase 1 — scope, API and what comes next

## What Phase 1 delivers

Phase 1 is the working foundation of the Campus Lost and Found Portal: everything needed to
register, log in, post a listing, find it again, and manage it.

**Backend**

- Express application with a layered structure (routes → controllers → models).
- MongoDB connection through Mongoose, with schema-level validation and indexes for search and filters.
- Three collections: `users`, `items`, `claims` (the claim schema exists; its workflow is Phase 2).
- JWT authentication with bcrypt hashing, protected routes, owner/admin authorization and rate limiting.
- REST API for auth and listings, with a single JSON error shape and a central error handler.
- Image upload through multer (type and size checked, random filename).
- Seed script: 3 demo accounts and 14 realistic sample listings.

**Frontend**

- Seven responsive pages built with semantic HTML5 and a shared design system.
- JavaScript ES6 modules: `api.js` (fetch + token), `auth.js` (session + guards), `ui.js` (rendering helpers), one module per page.
- Client-side validation mirroring the server rules, with field-level error messages.
- Accessible markup: skip link, labelled form controls, `aria-live` regions, visible focus states, keyboard-friendly menus.
- Loading skeletons, empty states and toasts.

**Supporting material**

- 26-request Postman collection with automated assertions.
- Smoke test covering 23 route, validation and security checks.
- This document and the project README.

## What Phase 2 adds

1. **Claim management** — `POST /api/items/:id/claims`, `GET /api/claims/mine`,
   `GET /api/claims/received`, `PATCH /api/claims/:id` (approve/reject). Approving a claim moves the
   item to `claimed`; the UI gets a claim form on the item page and a claims tab on the dashboard.
2. **Admin dashboard** — listing and claim moderation, item status control, and statistics
   (totals by type, category and location, plus a 30-day trend chart).
3. **Dashboard charts** — a small hand-drawn SVG or canvas chart, no external library, so it stays
   inside the Content-Security-Policy.
4. **Duplicate-item alerts** — when a new listing is posted, look for a likely counterpart of the
   opposite type in the same category and location within a date window, and show "possible match".
5. **Deployment** — MongoDB Atlas plus a Node host, with the live URL added to the README.
6. **Project report** — written in the prescribed Sai University format, with screenshots.

## Data model

### User

| Field | Type | Notes |
|---|---|---|
| `name` | String | 2–60 characters, required |
| `email` | String | unique, lowercased, validated |
| `password` | String | bcrypt hash, `select: false` |
| `role` | String | `user` or `admin`, defaults to `user` |
| `department`, `phone` | String | optional profile fields |
| `isActive` | Boolean | deactivated accounts cannot log in |
| timestamps | | `createdAt`, `updatedAt` |

### Item

| Field | Type | Notes |
|---|---|---|
| `title` | String | 3–100 characters |
| `description` | String | 10–1000 characters |
| `category` | String | enum from `constants.js` (11 values) |
| `location` | String | enum of 12 campus buildings |
| `locationDetail` | String | optional exact spot |
| `type` | String | `lost` or `found` |
| `dateLostOrFound` | Date | cannot be in the future |
| `status` | String | `open`, `claimed`, `returned`, `closed` |
| `imageUrl` | String | `/uploads/<random-name>.jpg` |
| `contactInfo` | String | optional handover note |
| `owner` | ObjectId → User | indexed |
| `views` | Number | incremented on each detail view |

Indexes: text index on `title` + `description`, compound `type + status + createdAt`, plus
`category` and `location`.

### Claim (Phase 2 workflow)

| Field | Type | Notes |
|---|---|---|
| `item` | ObjectId → Item | indexed |
| `claimant` | ObjectId → User | indexed |
| `message` | String | 10–500 characters, why the item is theirs |
| `proof` | String | optional description of proof |
| `status` | String | `pending`, `approved`, `rejected` |
| `reviewedBy`, `reviewedAt`, `reviewNote` | | filled when a reviewer acts |

A unique index on `item + claimant` prevents duplicate claims.

## Conventions worth knowing before extending the code

- **Errors**: throw `ApiError.badRequest(...)` / `notFound(...)` / `forbidden(...)` from a controller;
  `errorHandler` turns it into JSON. Wrap async handlers in `asyncHandler` so rejections reach it.
- **Responses**: always `{ success, message, data }` on the way out; the frontend's `apiFetch`
  unwraps `data` and throws an `ApiError` with `status` and field `details` on failure.
- **Vocabulary**: add a category or campus building in `src/models/constants.js` only — the API,
  validation and both frontend dropdowns read from `/api/meta/options`.
- **Authorization**: `protect` for "must be logged in", `restrictTo('admin')` for role checks,
  `optionalAuth` when a public route shows extra detail to signed-in users.
