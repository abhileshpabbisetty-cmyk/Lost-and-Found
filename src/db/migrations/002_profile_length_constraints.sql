-- Profile fields are validated in the application; these constraints make the
-- database enforce the same limits for any writer that bypasses the API.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'users_department_len'
  ) then
    alter table users add constraint users_department_len check (char_length(department) <= 100);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'users_phone_len'
  ) then
    alter table users add constraint users_phone_len check (char_length(phone) <= 20);
  end if;
end $$;
