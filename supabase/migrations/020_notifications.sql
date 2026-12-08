-- =====================================================================
-- 020_notifications.sql  (needs 001; run after the other numbered migrations)
--
-- In-app notifications, phase 1 (bell + /notifications page). It changes NO money logic: no money
-- table, function, policy or ledger row is touched. The only things added to existing tables are
-- AFTER triggers on deposits and notices, and every one of them swallows its own errors.
--
--   notifications          one row per (recipient, event). Stores type + a small data snapshot;
--                          the app builds the sentence. Never a photo link, phone number or balance.
--   notification_cleanup   one row: when the retention cleanup last ran.
--
-- Who gets what:
--   member submits a deposit (pending)      -> every active admin / super admin
--   a pending deposit is approved/rejected  -> that member only
--   a notice is posted                      -> every active member except the author
--   a notice's title or body changes        -> the same row again, unread (except the editor)
--   a notice is deleted                     -> its notifications are deleted
--
--   - rows are written ONLY by the triggers below (security definer);
--   - a signed-in user reads only their own rows, only while active, and "a deposit is waiting"
--     rows only while still an admin; the only column they can change is read_at;
--   - anon has no access at all; pending members receive nothing;
--   - retention: read rows older than 90 days and any row older than 180 days are deleted,
--     at most once a day, when somebody marks notifications as read (pg_cron is not needed).
-- A self-check at the end stops the migration if anything is not as described.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.notifications (
  id           uuid        primary key default gen_random_uuid(),
  recipient_id uuid        not null references public.profiles (id) on delete cascade,
  type         text        not null check (type in ('notice_posted', 'notice_updated',
                                                    'deposit_submitted', 'deposit_approved', 'deposit_rejected')),
  event_key    text        not null check (char_length(event_key) between 1 and 200),
  entity_type  text        not null check (entity_type in ('notice', 'deposit')),
  entity_id    uuid        not null,
  actor_id     uuid,                       -- no foreign key on purpose: never a reason for an insert to fail
  data         jsonb       not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  created_at   timestamptz not null default now(),
  read_at      timestamptz
);

create unique index if not exists notifications_recipient_event_key on public.notifications (recipient_id, event_key);
create index if not exists notifications_recipient_new_idx on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread_idx        on public.notifications (recipient_id) where read_at is null;
create index if not exists notifications_entity_idx        on public.notifications (entity_type, entity_id);

create table if not exists public.notification_cleanup (
  id     boolean     primary key default true check (id),
  ran_at timestamptz not null
);
insert into public.notification_cleanup (id, ran_at) values (true, '-infinity') on conflict (id) do nothing;

-- ---------- privileges + RLS ----------
revoke all on public.notifications, public.notification_cleanup from public, anon, authenticated, service_role;
grant select           on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

alter table public.notifications        enable row level security;
alter table public.notification_cleanup enable row level security;   -- no policy and no grant: functions only

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (recipient_id = auth.uid()
         and public.is_active_member()
         and (type <> 'deposit_submitted' or public.is_admin()));

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (recipient_id = auth.uid()
         and public.is_active_member()
         and (type <> 'deposit_submitted' or public.is_admin()))
  with check (recipient_id = auth.uid());

-- ---------- creation: AFTER triggers only ----------
-- Each body is wrapped so a notification problem can never block a deposit, an approval or a notice.

create or replace function public.notify_deposit_submitted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into public.notifications (recipient_id, type, event_key, entity_type, entity_id, actor_id, data)
    select a.id, 'deposit_submitted', 'deposit:' || new.id || ':submitted', 'deposit', new.id, new.member_id,
           jsonb_build_object('member_name', m.full_name, 'member_name_bn', m.full_name_bn, 'amount', new.amount)
      from public.profiles a
      join public.profiles m on m.id = new.member_id
     where a.status = 'active' and a.role in ('admin', 'super_admin')
    on conflict (recipient_id, event_key) do nothing;
  exception when others then
    raise warning 'notify_deposit_submitted failed (%): %', sqlstate, sqlerrm;
  end;
  return null;
end $$;

create or replace function public.notify_deposit_decided() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into public.notifications (recipient_id, type, event_key, entity_type, entity_id, actor_id, data)
    select p.id,
           case new.status when 'approved' then 'deposit_approved' else 'deposit_rejected' end,
           'deposit:' || new.id || ':decided', 'deposit', new.id, new.reviewed_by,
           case new.status
             when 'approved' then jsonb_build_object('amount', new.amount)
             else jsonb_build_object('amount', new.amount, 'reason', new.reject_reason)
           end
      from public.profiles p
     where p.id = new.member_id and p.status <> 'pending'
    on conflict (recipient_id, event_key) do nothing;
  exception when others then
    raise warning 'notify_deposit_decided failed (%): %', sqlstate, sqlerrm;
  end;
  return null;
end $$;

-- One row per user per notice: posting creates it, editing brings the same row back as unread.
create or replace function public.notify_notice_posted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into public.notifications (recipient_id, type, event_key, entity_type, entity_id, actor_id, data)
    select p.id, 'notice_posted', 'notice:' || new.id, 'notice', new.id, coalesce(auth.uid(), new.created_by),
           jsonb_build_object('title', new.title)
      from public.profiles p
     where p.status = 'active' and p.id is distinct from coalesce(auth.uid(), new.created_by)
    on conflict (recipient_id, event_key) do nothing;
  exception when others then
    raise warning 'notify_notice_posted failed (%): %', sqlstate, sqlerrm;
  end;
  return null;
end $$;

create or replace function public.notify_notice_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    -- nobody keeps the old title, including people who are not told about the edit
    update public.notifications
       set data = jsonb_build_object('title', new.title)
     where entity_type = 'notice' and entity_id = new.id;

    insert into public.notifications (recipient_id, type, event_key, entity_type, entity_id, actor_id, data)
    select p.id, 'notice_updated', 'notice:' || new.id, 'notice', new.id, coalesce(auth.uid(), new.created_by),
           jsonb_build_object('title', new.title)
      from public.profiles p
     where p.status = 'active' and p.id is distinct from coalesce(auth.uid(), new.created_by)
    on conflict (recipient_id, event_key) do update
       set type = excluded.type, actor_id = excluded.actor_id, data = excluded.data,
           created_at = now(), read_at = null;
  exception when others then
    raise warning 'notify_notice_updated failed (%): %', sqlstate, sqlerrm;
  end;
  return null;
end $$;

create or replace function public.notify_notice_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    delete from public.notifications where entity_type = 'notice' and entity_id = old.id;
  exception when others then
    raise warning 'notify_notice_deleted failed (%): %', sqlstate, sqlerrm;
  end;
  return null;
end $$;

-- "zz": runs after the existing deposit triggers (ledger posting, audit)
drop trigger if exists deposits_zz_notify_submitted on public.deposits;
create trigger deposits_zz_notify_submitted after insert on public.deposits
  for each row when (new.status = 'pending' and not new.is_historical)
  execute function public.notify_deposit_submitted();

drop trigger if exists deposits_zz_notify_decided on public.deposits;
create trigger deposits_zz_notify_decided after update on public.deposits
  for each row when (old.status = 'pending' and new.status in ('approved', 'rejected'))
  execute function public.notify_deposit_decided();

drop trigger if exists notices_notify_posted on public.notices;
create trigger notices_notify_posted after insert on public.notices
  for each row execute function public.notify_notice_posted();

drop trigger if exists notices_notify_updated on public.notices;
create trigger notices_notify_updated after update on public.notices
  for each row when (old.title is distinct from new.title or old.body is distinct from new.body)   -- not for pinning
  execute function public.notify_notice_updated();

drop trigger if exists notices_notify_deleted on public.notices;
create trigger notices_notify_deleted after delete on public.notices
  for each row execute function public.notify_notice_deleted();

-- ---------- retention (lazy, at most once a day) ----------
create or replace function public.purge_old_notifications() returns void
language plpgsql security definer set search_path = '' as $$
begin
  begin
    update public.notification_cleanup set ran_at = now() where id and ran_at < now() - interval '1 day';
    if found then
      delete from public.notifications
       where (read_at is not null and created_at < now() - interval '90 days')
          or created_at < now() - interval '180 days';
    end if;
  exception when others then
    raise warning 'purge_old_notifications failed (%): %', sqlstate, sqlerrm;
  end;
end $$;

-- ---------- the app's only write: mark as read (null = all of the caller's) ----------
create or replace function public.mark_notifications_read(ids uuid[] default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare v_count integer;
begin
  update public.notifications n
     set read_at = now()
   where n.recipient_id = auth.uid() and n.read_at is null and (ids is null or n.id = any (ids));
  get diagnostics v_count = row_count;
  perform public.purge_old_notifications();
  return v_count;
end $$;

revoke all on function public.notify_deposit_submitted()       from public, anon, authenticated, service_role;
revoke all on function public.notify_deposit_decided()         from public, anon, authenticated, service_role;
revoke all on function public.notify_notice_posted()           from public, anon, authenticated, service_role;
revoke all on function public.notify_notice_updated()          from public, anon, authenticated, service_role;
revoke all on function public.notify_notice_deleted()          from public, anon, authenticated, service_role;
revoke all on function public.purge_old_notifications()        from public, anon, authenticated, service_role;
revoke all on function public.mark_notifications_read(uuid[])  from public, anon, authenticated, service_role;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
-- needed because mark_notifications_read runs as the caller; it only ever deletes expired rows
grant execute on function public.purge_old_notifications()       to authenticated;

-- ---------- prove it ----------
do $$
declare t text; f text; v text;
begin
  foreach t in array array['public.notifications', 'public.notification_cleanup'] loop
    if not (select relrowsecurity from pg_class where oid = t::regclass) then
      raise exception '020 check failed: RLS is off on %', t;
    end if;
    if has_table_privilege('anon', t, 'select, insert, update, delete, truncate, references, trigger')
       or has_any_column_privilege('anon', t, 'select, insert, update, references') then
      raise exception '020 check failed: anon has access to %', t;
    end if;
    if has_table_privilege('authenticated', t, 'insert, update, delete, truncate')
       or has_any_column_privilege('authenticated', t, 'insert') then
      raise exception '020 check failed: authenticated can write %', t;
    end if;
  end loop;

  select string_agg(a.attname, ', ') into v
    from pg_attribute a
   where a.attrelid = 'public.notifications'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', a.attrelid, a.attnum, 'update');
  if v is distinct from 'read_at' then
    raise exception '020 check failed: authenticated can update: %', coalesce(v, 'nothing');
  end if;

  if not exists (select 1 from pg_index i join pg_class c on c.oid = i.indexrelid
                  where i.indrelid = 'public.notifications'::regclass
                    and c.relname = 'notifications_recipient_event_key' and i.indisunique) then
    raise exception '020 check failed: the unique index is missing';
  end if;

  select string_agg(w.name, ', ') into v
    from (values ('deposits_zz_notify_submitted', 'public.deposits'),
                 ('deposits_zz_notify_decided',   'public.deposits'),
                 ('notices_notify_posted',        'public.notices'),
                 ('notices_notify_updated',       'public.notices'),
                 ('notices_notify_deleted',       'public.notices')) as w(name, rel)
   where not exists (select 1 from pg_trigger g
                      where g.tgname = w.name and g.tgrelid = w.rel::regclass and g.tgenabled <> 'D');
  if v is not null then raise exception '020 check failed: missing triggers: %', v; end if;

  foreach f in array array['public.notify_deposit_submitted()', 'public.notify_deposit_decided()',
                           'public.notify_notice_posted()', 'public.notify_notice_updated()',
                           'public.notify_notice_deleted()', 'public.purge_old_notifications()',
                           'public.mark_notifications_read(uuid[])'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure
                    and 'search_path=""' = any (coalesce(p.proconfig, '{}'))) then
      raise exception '020 check failed: % has no empty search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then
      raise exception '020 check failed: anon can run %', f;
    end if;
    if f <> 'public.mark_notifications_read(uuid[])' then
      if not exists (select 1 from pg_proc p where p.oid = f::regprocedure
                      and p.prosecdef and pg_get_userbyid(p.proowner) = 'postgres') then
        raise exception '020 check failed: % must be security definer and owned by postgres', f;
      end if;
    end if;
  end loop;
  if (select prosecdef from pg_proc where oid = 'public.mark_notifications_read(uuid[])'::regprocedure) then
    raise exception '020 check failed: mark_notifications_read must run as the caller';
  end if;

  raise notice '020 ok: notifications ready';
end $$;
