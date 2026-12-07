-- =====================================================================
-- 018_message_show_in.sql  (run AFTER 017; it touches no money table, function or policy)
--
-- Where a message is shown on the welcome page:
--   'daily'    = only the "message of the day" card (and the small rotating card in the hero),
--   'showcase' = only the big animated section,
--   'both'     = both places (default, so every existing row keeps showing everywhere).
-- Visitors (anon) may read the new column; every other rule of 016 / 017 stays the same.
-- Safe to run more than once.
-- =====================================================================

alter table public.messages add column if not exists show_in text not null default 'both';

alter table public.messages drop constraint if exists messages_show_in_ok;
alter table public.messages add constraint messages_show_in_ok
  check (show_in in ('daily', 'showcase', 'both'));

grant select (show_in) on public.messages to anon;   -- anon has column-level SELECT only

-- ---------- prove it ----------
do $$
declare v text;
begin
  -- anon: still no table-wide privilege, nothing but SELECT, and never created_by
  select string_agg(privilege_type, ', ') into v
    from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'messages' and grantee in ('anon', 'PUBLIC');
  if v is not null then raise exception '018 check failed: anon table grants: %', v; end if;
  if exists (select 1 from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'messages' and grantee = 'anon'
                and (privilege_type <> 'SELECT' or column_name = 'created_by')) then
    raise exception '018 check failed: anon may do more than read public columns';
  end if;
  if not exists (select 1 from information_schema.column_privileges
                  where table_schema = 'public' and table_name = 'messages' and grantee = 'anon'
                    and column_name = 'show_in' and privilege_type = 'SELECT') then
    raise exception '018 check failed: anon cannot read show_in';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.messages'::regclass) then
    raise exception '018 check failed: RLS is off';
  end if;

  raise notice '018 ok: message placement ready';
end $$;
