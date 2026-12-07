-- =====================================================================
-- 017_message_reflections.sql  (run AFTER 016; it touches no money table, function or policy)
--
-- Optional "ask yourself" questions for a message: 1 to 3 short Bengali questions, or none (null).
-- Visitors (anon) may read the new column; every other rule of 016 stays the same.
-- Safe to run more than once.
-- =====================================================================

alter table public.messages add column if not exists reflection_bn text[];

alter table public.messages drop constraint if exists messages_reflection_ok;
alter table public.messages add constraint messages_reflection_ok
  check (reflection_bn is null or cardinality(reflection_bn) between 1 and 3);

grant select (reflection_bn) on public.messages to anon;   -- anon has column-level SELECT only

-- ---------- prove it ----------
do $$
declare v text;
begin
  -- anon: still no table-wide privilege, nothing but SELECT, and never created_by
  select string_agg(privilege_type, ', ') into v
    from information_schema.role_table_grants
   where table_schema = 'public' and table_name = 'messages' and grantee in ('anon', 'PUBLIC');
  if v is not null then raise exception '017 check failed: anon table grants: %', v; end if;
  if exists (select 1 from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'messages' and grantee = 'anon'
                and (privilege_type <> 'SELECT' or column_name = 'created_by')) then
    raise exception '017 check failed: anon may do more than read public columns';
  end if;
  if not exists (select 1 from information_schema.column_privileges
                  where table_schema = 'public' and table_name = 'messages' and grantee = 'anon'
                    and column_name = 'reflection_bn' and privilege_type = 'SELECT') then
    raise exception '017 check failed: anon cannot read reflection_bn';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.messages'::regclass) then
    raise exception '017 check failed: RLS is off';
  end if;

  raise notice '017 ok: message reflections ready';
end $$;
