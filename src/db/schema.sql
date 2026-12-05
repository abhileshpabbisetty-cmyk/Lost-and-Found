-- ===========================================================================
-- Campus Lost and Found Portal - PostgreSQL schema (Supabase compatible)
--
-- Run once in the Supabase SQL editor, or with:  npm run db:init
-- The script is idempotent: running it again does not destroy data.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 60),
  email         text not null check (email like '%_@_%._%'),
  password_hash text not null,
  role          text not null default 'user' check (role in ('user', 'admin')),
  department    text not null default '',
  phone         text not null default '',
  is_active     boolean not null default true,
  -- Incremented on logout and password change; older tokens stop validating.
  token_version integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint users_department_len check (char_length(department) <= 100),
  constraint users_phone_len check (char_length(phone) <= 20)
);

-- Emails are compared case-insensitively, so the uniqueness rule must be too.
create unique index if not exists users_email_lower_idx on users (lower(email));

-- ---------------------------------------------------------------------------
-- items  (a lost or found listing)
-- ---------------------------------------------------------------------------
create table if not exists items (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references users (id) on delete cascade,
  title              text not null check (char_length(title) between 3 and 100),
  description        text not null check (char_length(description) between 10 and 1000),
  category           text not null,
  location           text not null,
  location_detail    text not null default '',
  type               text not null check (type in ('lost', 'found')),
  date_lost_or_found date not null,
  status             text not null default 'open'
                     check (status in ('open', 'claimed', 'returned', 'closed')),
  image_url          text not null default '',
  contact_info       text not null default '',
  views              integer not null default 0 check (views >= 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists items_type_status_created_idx on items (type, status, created_at desc);
create index if not exists items_category_idx on items (category);
create index if not exists items_location_idx on items (location);
create index if not exists items_owner_idx on items (owner_id);
create index if not exists items_date_idx on items (date_lost_or_found desc);
-- The default listing order is "newest first".
create index if not exists items_created_idx on items (created_at desc);

-- ---------------------------------------------------------------------------
-- claims  (schema ready; the workflow ships in Phase 2)
-- ---------------------------------------------------------------------------
create table if not exists claims (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references items (id) on delete cascade,
  claimant_id uuid not null references users (id) on delete cascade,
  message     text not null check (char_length(message) between 10 and 500),
  proof       text not null default '',
  status      text not null default 'pending'
              check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint claims_one_per_user_per_item unique (item_id, claimant_id)
);

create index if not exists claims_item_idx on claims (item_id);
create index if not exists claims_claimant_idx on claims (claimant_id);
create index if not exists claims_status_idx on claims (status);
create index if not exists claims_item_status_idx on claims (item_id, status);


-- ---------------------------------------------------------------------------
-- item_images  (photos are stored in the database, not on disk)
--
-- A deployed container's filesystem is wiped on every redeploy, so keeping
-- uploads in Postgres is what makes them survive. The blob lives in its own
-- table so listing queries never drag image bytes along with them.
-- ---------------------------------------------------------------------------
create table if not exists item_images (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid references items (id) on delete cascade,
  mime_type  text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  -- The application caps uploads at MAX_UPLOAD_MB (2 MB by default); the
  -- database allows headroom up to 5 MB in case that setting is raised.
  byte_size  integer not null check (byte_size > 0 and byte_size <= 5242880),
  data       bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists item_images_item_idx on item_images (item_id);

-- ---------------------------------------------------------------------------
-- Convenience view used by the (Phase 2) admin dashboard.
-- ---------------------------------------------------------------------------
create or replace view item_stats as
select
  count(case when type = 'lost' then 1 end)      as lost_count,
  count(case when type = 'found' then 1 end)     as found_count,
  count(case when status = 'returned' then 1 end) as returned_count,
  count(*)                                        as total_count
from items;
