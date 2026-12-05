# API testing with Postman

The collection in `postman/Campus-Lost-and-Found.postman_collection.json` holds
**55 requests** across 8 groups. It creates its own users and listings, stores the
ids it needs in collection variables, and generates a fresh email on every run, so
it can be run repeatedly without duplicate-email errors.

## Before you run

1. Open Postman, click **Import**, and select the collection file.
2. Click the collection name, open the **Variables** tab, and set:

| Variable | Value |
|---|---|
| `baseUrl` | your deployed URL, e.g. `https://campus-lost-and-found-krgp.onrender.com` (no trailing slash) |
| `adminEmail` | an admin account on that database |
| `adminPassword` | that account's password |

The other variables (`token`, `tokenB`, `itemId`, `claimId`, `adminToken`, …) are
filled in by the requests themselves. Leave them empty.

### Let the script fill the environment for you

Instead of typing credentials, run this once against the same database the API uses:

```bash
npm run test:accounts
```

It creates (or resets) three accounts with freshly generated passwords and writes
`postman/Campus-Lost-and-Found.generated.postman_environment.json`, with `baseUrl`,
`adminEmail`, `adminPassword` and both student logins already filled in. Import that
file, select it in the environment dropdown, and run the collection — nothing to type.

The generated file is git-ignored, so the passwords never enter the repository.
Point it somewhere else with `BASE_URL=http://localhost:5001 npm run test:accounts`.

To set your own passwords instead, pass them as environment variables:
`ADMIN_PASSWORD=… STUDENTONE_PASSWORD=… STUDENTTWO_PASSWORD=… npm run test:accounts`.

## Running it

1. Select the collection in the sidebar.
2. Click **Run** (or the collection's ⋯ menu → **Run collection**).
3. Leave all folders ticked, set **Iterations** to 1, and click **Run Campus Lost and Found Portal - API**.

The run takes about 30 seconds against a warm server. On Render's free plan the
first request may take 30 seconds while the service wakes up — that is normal, not
a failure.

Order matters: run the whole collection top to bottom. Groups 04 and 05 delete the
listing they create, and group 06 logs out the token created in group 02.

## What each group proves

| Group | Covers |
|---|---|
| 01 Health and metadata | Liveness, database readiness, filter options |
| 02 Authentication | Registration, duplicate handling, login, wrong password, profile read/update, validation |
| 03 Item retrieval and search | Listing, keyword search, wildcard escaping, filters, sorting, invalid dates, detail, 404s, unauthorized |
| 04 Create, update and delete | Create with and without a token, invalid input, type checking, update, status validation, my listings |
| 05 Authorization rules | A second user's listing, cross-user 403, anonymous 401, delete, delete again (404) |
| 06 Images and session | Image id validation, missing image, logout, token revoked afterwards, JSON 404 |
| 07 Claims | Submit, duplicate 409, my claims, received claims, stranger cannot approve, owner approves, item becomes claimed |
| 08 Admin dashboard | 401 without a token, 403 for a normal user, statistics shape, item and claim lists, status change |

## Screenshots to capture

Take these six; they are the evidence for the report and the submission.

1. **Collection imported** — the sidebar showing all 8 folders expanded.
2. **A successful request** — open `02 → Register a new user`, show the request body and the `201` response with the token.
3. **A validation failure** — open `04 → Create with invalid input`, show the `400` response and the `errors` object listing each bad field.
4. **An unauthorized request** — open `02 → Get my profile without a token`, show the `401`.
5. **A forbidden request** — open `05 → Delete another user's listing`, show the `403` with a valid token.
6. **The run summary** — the Collection Runner's results screen showing every request passed, with the total count visible.

For the report, also capture the app itself: home page, browse with filters applied,
an item detail page with the claim form, the report form, the dashboard with the
claims tabs, and the admin dashboard with the chart.

## Exporting the results

On the run summary screen click **Export Results** and save the JSON file. Keep it
with your submission as machine-readable evidence alongside the screenshots.

## If something fails

| Symptom | Cause |
|---|---|
| `401` on every request | You ran a single request instead of the collection, so `token` is empty. Run the whole collection. |
| `403` on the admin group | `adminEmail` / `adminPassword` are empty or wrong. |
| `429 Too many attempts` | The auth rate limit is 30 requests per 15 minutes per IP. Wait, or restart the server. |
| `503` on Database readiness | The deployed API cannot reach PostgreSQL — check `DATABASE_URL` on Render. |
| First request times out | The free Render instance was asleep. Run it again. |
| `404` on `GET /api/items/{{itemId}}` | You ran group 03 before group 03's "List items" request, so `itemId` was empty. Run the collection in order. |
