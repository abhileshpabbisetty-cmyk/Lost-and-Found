# Phase 2 — claims and the admin dashboard

Phase 2 completes the two features the project brief requires that Phase 1 left
out: claim management and an admin dashboard with statistics.

## Claim management

A **claim** is one person asserting that a found item belongs to them.

**Rules enforced by the API**

- Only `found` listings can be claimed. If you lost something, you post a lost
  listing instead.
- You cannot claim your own listing.
- One claim per person per item, backed by `unique (item_id, claimant_id)`.
- Listings that are `closed` or `returned` accept no new claims.
- The claim message must be 10–500 characters; proof is optional, up to 300.

**Reviewing**

- Only the owner of the listing, or an admin, may approve or reject.
- A claim can be reviewed once; a second attempt returns 400.
- **Approving** runs inside a transaction and does three things: marks the claim
  `approved`, sets the item's status to `claimed`, and rejects every other
  pending claim on that item with the note "Another claim for this item was approved".
- **Rejecting** records the reviewer's note and leaves the item alone.

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/items/:id/claims` | Signed in |
| GET | `/api/claims/mine` | Signed in — claims I submitted |
| GET | `/api/claims/received` | Signed in — claims on my listings |
| PATCH | `/api/claims/:id` | Listing owner or admin |

In the UI: a claim form appears on any found item you do not own, and the
dashboard gains **My claims** and **Claims received** tabs with approve/reject.

## Admin dashboard

`/admin.html`, available only to accounts with `role = 'admin'`. The server
enforces this with `protect` + `restrictTo('admin')`; hiding the nav link is
cosmetic, not the security boundary.

| Method | Endpoint | Returns |
|---|---|---|
| GET | `/api/admin/stats` | Totals, 14-day trend, breakdown by category and location, claims by status |
| GET | `/api/admin/items` | Every listing, with the usual filters and pagination |
| PATCH | `/api/admin/items/:id` | Change a listing's status |
| GET | `/api/admin/claims` | Every claim, optionally `?status=pending` |

The page shows seven headline numbers, a 14-day bar chart drawn as SVG (the
Content-Security-Policy forbids inline styles, so the bars use attributes, not
CSS), category and location tables, a filterable claim list and a listing table
where an admin can move any item between open, claimed, returned and closed.

## Creating an admin account

```bash
ADMIN_EMAIL=admin@saiuniversity.edu ADMIN_PASSWORD='a-long-password' npm run admin:password
```

This sets the password and bumps the account's token version, revoking any
tokens issued earlier. The seed script refuses to run in production precisely so
that a published demo password can never become a live admin login.

## Testing

`npm run test:api` now runs **148 checks**, including the whole claim lifecycle
(submit, duplicate, own listing, wrong item type, missing item, stranger review,
approve, competing claim auto-rejected, re-review refused) and the admin surface
(401 without a token, 403 for a normal user, statistics shape, filters, status
changes, invalid status).

## What is still open

- Deployment screenshots and the written report (submission artefacts, not code).
- A notification when a claim is decided (email or in-app badge).
- Pagination on the admin claim list, which currently returns everything.
