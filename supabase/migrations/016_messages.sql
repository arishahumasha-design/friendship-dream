-- =====================================================================
-- 016_messages.sql  (run AFTER 015; it touches no money table, function or policy)
--
-- New table public.messages: hadith / Quran / quotes shown on the public welcome page.
--   - anon and logged-in users read PUBLISHED rows only (anon cannot read created_by);
--   - active admins / super admins read everything and can insert, update, delete;
--   - source is required for hadith and Quran;
--   - a hadith can be published only with verified_by_admin = true;
--   - only a published row can be pinned, and only one row is pinned at a time;
--   - every change is written to audit_log (existing audit_row trigger).
-- A self-check at the end stops the migration if anything is not as described.
-- Safe to run more than once.
-- =====================================================================


create table if not exists public.messages (
  id                uuid        primary key default gen_random_uuid(),
  kind              text        not null check (kind in ('hadith', 'quran', 'quote')),
  body_bn           text        not null check (char_length(btrim(body_bn)) between 1 and 1000),
  arabic            text        check (arabic is null or char_length(arabic) <= 1000),
  source            text        check (source is null or char_length(source) <= 200),
  category          text        check (category is null or char_length(category) <= 40),
  status            text        not null default 'draft' check (status in ('draft', 'published')),
  is_pinned         boolean     not null default false,
  sort_order        integer     not null default 0,
  verified_by_admin boolean     not null default false,
  created_by        uuid        references public.profiles (id),
  created_at        timestamptz not null default now(),
  constraint messages_source_required
    check (kind = 'quote' or coalesce(btrim(source), '') <> ''),
  constraint messages_hadith_verified
    check (not (kind = 'hadith' and status = 'published' and not verified_by_admin))
);

create index if not exists messages_order_idx on public.messages (status, sort_order, created_at);
create unique index if not exists messages_one_pin on public.messages ((true)) where is_pinned;

-- History fields are set by the database; a draft cannot stay pinned; pinning one unpins the others.
-- Runs as the calling role, so RLS still decides who may write.
create or replace function public.messages_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.id         := old.id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  if new.status <> 'published' then
    new.is_pinned := false;
  end if;
  if new.is_pinned then
    update public.messages set is_pinned = false where is_pinned and id <> new.id;
  end if;
  return new;
end $$;
revoke all on function public.messages_guard() from public, anon, authenticated, service_role;

drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert or update on public.messages
  for each row execute function public.messages_guard();

drop trigger if exists audit_messages on public.messages;
create trigger audit_messages after insert or update or delete on public.messages
  for each row execute function public.audit_row();

-- ---------- privileges ----------
revoke all on public.messages from public, anon, authenticated, service_role;
grant select (id, kind, body_bn, arabic, source, category, status, is_pinned, sort_order, verified_by_admin, created_at)
  on public.messages to anon;
grant select, insert, update, delete on public.messages to authenticated;
grant select on public.messages to service_role;

-- ---------- RLS ----------
alter table public.messages enable row level security;

drop policy if exists messages_public_select on public.messages;
drop policy if exists messages_admin_select  on public.messages;
drop policy if exists messages_admin_insert  on public.messages;
drop policy if exists messages_admin_update  on public.messages;
drop policy if exists messages_admin_delete  on public.messages;

create policy messages_public_select on public.messages for select to anon, authenticated
  using (status = 'published');
create policy messages_admin_select on public.messages for select to authenticated
  using (public.is_admin());
create policy messages_admin_insert on public.messages for insert to authenticated
  with check (public.is_admin());
create policy messages_admin_update on public.messages for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy messages_admin_delete on public.messages for delete to authenticated
  using (public.is_admin());

-- ---------- prove it ----------
do $$
declare v text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.messages'::regclass) then
    raise exception '016 check failed: RLS is off';
  end if;

  -- anon: no table-wide privilege and no column privilege other than SELECT
  select string_agg(privilege_type, ', ') into v
    from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'messages' and grantee in ('anon', 'PUBLIC');
  if v is not null then raise exception '016 check failed: anon table grants: %', v; end if;
  if exists (select 1 from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'messages' and grantee = 'anon'
                and (privilege_type <> 'SELECT' or column_name = 'created_by')) then
    raise exception '016 check failed: anon may do more than read public columns';
  end if;

  -- every write policy needs an admin; the only open SELECT is for published rows
  select string_agg(policyname, ', ') into v
    from pg_policies
   where schemaname = 'public' and tablename = 'messages'
     and (cmd = 'ALL'
          or (cmd = 'INSERT' and position('is_admin()' in coalesce(with_check, '')) = 0)
          or (cmd in ('UPDATE', 'DELETE') and position('is_admin()' in coalesce(qual, '')) = 0)
          or (cmd = 'SELECT' and position('is_admin()' in coalesce(qual, '')) = 0
                             and position('published' in coalesce(qual, '')) = 0));
  if v is not null then raise exception '016 check failed: open policies: %', v; end if;

  select string_agg(t, ', ') into v
    from unnest(array['messages_guard', 'audit_messages']) t
   where not exists (select 1 from pg_trigger
                      where tgname = t and tgrelid = 'public.messages'::regclass and not tgisinternal);
  if v is not null then raise exception '016 check failed: missing triggers: %', v; end if;

  raise notice '016 ok: messages table ready';
end $$;
