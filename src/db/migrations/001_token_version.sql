-- Adds token versioning to an existing database.
-- Fresh installs get the column from schema.sql; this makes older deployments
-- match without dropping data.
alter table users add column if not exists token_version integer not null default 0;
