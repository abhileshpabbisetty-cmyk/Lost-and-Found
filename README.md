# Campus Lost & Found Portal

A full-stack web application for Sai University where students report lost belongings, post items
they have found, search listings by keyword and campus location, and manage their own reports.

Built for the **Web Technology and Internet Programming** individual project
(B.Tech Computer Science, School of Computing and Data Science, Sai University).

> **Status: Phase 1 complete.** The application is fully runnable: authentication, item reporting,
> search and filters, item management and the user dashboard all work against a real MongoDB
> database. Phase 2 (claims workflow, admin dashboard, charts, deployment) is described in
> [`docs/PHASE-1.md`](docs/PHASE-1.md).

---

## 1. What works right now

| Requirement | Where it lives | Status |
|---|---|---|
| Home page with recent items and search | `public/index.html`, `public/js/pages/home.js` | Done |
| Registration, login, logout, protected access | `src/controllers/authController.js`, `public/js/auth.js` | Done |
| Lost and found report form (name, category, description, location, date, image) | `public/report.html` | Done |
| Search by keyword, filter by category / location / type / status, sorting | `src/controllers/itemController.js`, `public/browse.html` | Done |
| User dashboard: view and manage personal listings | `public/dashboard.html` | Done |
| Claim management (submit / review / approve / reject) | Model defined, routes in Phase 2 | Phase 2 |
| Admin dashboard with statistics | In Phase 2 | Phase 2 |
| 10+ sample records | `src/seed/seed.js` (14 listings) | Done |
| Postman test suite | `postman/Campus-Lost-and-Found.postman_collection.json` (26 requests) | Done |

## 2. Technology stack

- **Frontend** — HTML5, CSS3, JavaScript ES6 modules. No framework and no build step.
- **Backend** — Node.js and Express.js with a layered structure (routes → controllers → models).
- **Database** — MongoDB with Mongoose (ODM), persistent storage with indexes.
- **Authentication** — JSON Web Tokens (Bearer) with bcrypt password hashing.
- **API testing** — Postman collection with automated assertions.
- **Version control** — Git and GitHub.

## 3. Project structure

```
campus-lost-and-found/
├── server.js                  # entry point: connect to Mongo, start Express
├── src/
│   ├── app.js                 # Express app: security, parsing, routes, static files, errors
│   ├── config/
│   │   ├── env.js             # reads and validates environment variables once
│   │   └── db.js              # Mongoose connection helpers
│   ├── models/
│   │   ├── constants.js       # categories, locations, statuses shared by API + UI
│   │   ├── User.js            # account schema, password hashing, safe JSON output
│   │   ├── Item.js            # listing schema with validation and indexes
│   │   └── Claim.js           # claim schema (workflow wired up in Phase 2)
│   ├── controllers/
│   │   ├── authController.js  # register, login, logout, me, update profile
│   │   └── itemController.js  # list, search, get, create, update, delete
│   ├── middleware/
│   │   ├── auth.js            # protect, optionalAuth, restrictTo(role)
│   │   ├── upload.js          # multer image upload with type/size checks
│   │   └── errorHandler.js    # 404 + single JSON error translator
│   ├── routes/                # authRoutes, itemRoutes, metaRoutes, index
│   ├── utils/                 # ApiError, asyncHandler, validators
│   └── seed/seed.js           # demo accounts + 14 sample listings
├── public/                    # the frontend served by Express
│   ├── index.html             # home
│   ├── browse.html            # search + filters
│   ├── item.html              # item detail
│   ├── report.html            # create / edit a listing
│   ├── login.html, register.html
│   ├── dashboard.html         # user dashboard
│   ├── css/styles.css         # design system + responsive layout
│   └── js/
│       ├── api.js             # fetch wrapper, token handling, typed errors
│       ├── auth.js            # session helpers, header rendering, guards
│       ├── ui.js              # escaping, dates, badges, cards, toasts
│       └── pages/             # one module per page
├── scripts/smoke-test.js      # route/validation/security smoke test
├── postman/                   # Postman collection (26 requests with assertions)
└── docs/PHASE-1.md            # phase scope, API reference, next steps
```

## 4. Getting started

### Prerequisites

- Node.js 18 or newer
- MongoDB running locally, **or** a free MongoDB Atlas cluster

### Steps

```bash
# 1. install dependencies
npm install

# 2. create your environment file
cp .env.example .env
#    then edit .env and set MONGODB_URI and JWT_SECRET

# 3. load the demo accounts and 14 sample listings
npm run seed

# 4. start the server
npm start          # http://localhost:5000
# or, with automatic restart on file changes:
npm run dev
```

Open <http://localhost:5000>.

### Demo accounts created by the seed script

| Role | Email | Password |
|---|---|---|
| Admin | `admin@saiuniversity.edu` | `Admin@12345` |
| Student | `abhilesh@saiuniversity.edu` | `Student@12345` |
| Student | `riya@saiuniversity.edu` | `Student@12345` |

Useful seed commands:

```bash
npm run seed            # add demo data, keep anything already there
npm run seed -- --reset # wipe users, items and claims first
```

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | no | Port the server listens on (default `5000`) |
| `NODE_ENV` | no | `development` or `production` |
| `MONGODB_URI` | **yes** | MongoDB connection string |
| `JWT_SECRET` | **yes** | Secret used to sign tokens — use a long random string |
| `JWT_EXPIRES_IN` | no | Token lifetime (default `7d`) |
| `CORS_ORIGIN` | no | Comma-separated list of allowed browser origins |
| `MAX_UPLOAD_MB` | no | Maximum image upload size (default `2`) |

## 5. API reference

Base URL: `http://localhost:5000/api`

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
| POST | `/items` | Private | Create a listing (JSON or multipart with `image`) |
| PATCH | `/items/:id` | Owner or admin | Update fields |
| DELETE | `/items/:id` | Owner or admin | Delete the listing and its image |

### Query parameters for `GET /items`

| Parameter | Example | Notes |
|---|---|---|
| `q` | `charger` | Case-insensitive search over title, description and exact spot |
| `category` | `Electronics` | Must match a value from `constants.js` |
| `location` | `Central Library` | Must match a campus building |
| `type` | `lost` / `found` | |
| `status` | `open` / `claimed` / `returned` / `closed` | |
| `sort` | `newest`, `oldest`, `date_desc`, `date_asc`, `title_asc` | `date_*` is the custom feature |
| `page`, `limit` | `2`, `12` | `limit` is capped at 50 |

### Example

```bash
# log in and capture the token
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"abhilesh@saiuniversity.edu","password":"Student@12345"}' | jq -r '.data.token')

# create a listing with an image
curl -X POST http://localhost:5000/api/items \
  -H "Authorization: Bearer $TOKEN" \
  -F 'title=Black Dell Charger' \
  -F 'description=65W charger with a white sticker on the brick.' \
  -F 'category=Electronics' \
  -F 'location=Central Library' \
  -F 'type=found' \
  -F 'dateLostOrFound=2026-11-20' \
  -F 'image=@charger.jpg'
```

Every response follows the same shape:

```json
{ "success": true,  "message": "...", "data": { } }
{ "success": false, "message": "...", "errors": { "field": "reason" } }
```

## 6. Custom feature

**Sorting by the date the item was lost or found** (`sort=date_desc` / `sort=date_asc`).
Every other sort option orders by when a listing was *posted*; this one orders by the event itself,
which is what a person hunting for their wallet actually cares about. It is implemented as a
whitelisted sort map in `src/models/constants.js`, so an arbitrary field can never be injected into
the query, and it is exposed in the browse page's "Sort by" dropdown.

## 7. Security measures

- Passwords hashed with bcrypt (10 salt rounds); the field is `select: false` so it never leaves the database by accident.
- JWT Bearer authentication with a 7-day expiry; protected routes verify the token **and** reload the user, so a deleted or deactivated account is rejected immediately.
- Role-based authorization: only the owner or an admin may edit or delete a listing. The admin role cannot be self-assigned through the registration endpoint.
- Rate limiting on `/api/auth/*` (30 requests per 15 minutes per IP) to slow down brute-force attempts.
- Input validation on every write, mirrored in the browser for instant feedback; Mongoose schema validation acts as the second line of defence.
- Query safety: keyword search escapes regular-expression characters, and filters/sorts are matched against whitelists.
- Uploads restricted to JPEG/PNG/WEBP/GIF, capped at 2 MB, stored under a random filename with a checked extension.
- Helmet security headers with an explicit Content-Security-Policy (no inline scripts or styles).
- Login failures return one generic message so the endpoint cannot be used to discover registered emails.
- Central error handler: internal stack traces are only included outside production.

## 8. Testing

```bash
npm run smoke
```

Runs 23 checks against the live Express app without needing a database: health endpoint, every page
served, CSS/JS delivered, security headers present, validation returning 400 with field errors,
malformed JSON handling, 401 guards on every protected route, and JSON 404s for unknown API paths.

For the full API suite, import
`postman/Campus-Lost-and-Found.postman_collection.json` into Postman, set `baseUrl`, run
**Login (success)** once to capture the token, then run the whole collection. It contains 26
requests with assertions covering successful calls, invalid input, retrieval, updates, unauthorized
access and forbidden cross-user actions.

## 9. Deployment notes

1. Create a free MongoDB Atlas cluster and copy the connection string into `MONGODB_URI`.
2. Set `NODE_ENV=production`, a strong `JWT_SECRET` and `CORS_ORIGIN` on the host.
3. Deploy to Render, Railway or a similar Node host; the start command is `npm start`.
4. Run `npm run seed` once against the production database (or create an admin account manually).
5. Uploaded images are written to `public/uploads`; on hosts with an ephemeral filesystem, mount a
   volume or switch `src/middleware/upload.js` to a cloud storage driver.

## 10. AI assistance disclosure

As required by the project brief, AI assistance was used during development for scaffolding,
boilerplate and documentation drafting. The code is written to be read and explained: every module
carries comments describing *why* it exists, and the structure follows the standard
routes → controllers → models layering so any part can be traced and modified during the viva.
