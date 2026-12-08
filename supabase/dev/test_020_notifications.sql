-- DEV / TEST ONLY. Tests migration 020 (notifications). NEVER run on the live project.
-- Everything happens inside one sub-transaction that is ROLLED BACK: no deposit, notice or
-- notification is kept (only the temporary result table).
-- Needs the fd.test.* accounts (supabase/dev/local/run.mjs seeds the same ones) and open books.
-- The last table shows PASS / FAIL per rule.

create temp table if not exists t020_results (n serial, test text, result text, detail text);
truncate t020_results;

-- act as a signed-in user, as 'anon', or as the database owner (p_role = 'owner')
create or replace function pg_temp.act(p uuid, p_role text default 'authenticated') returns void
language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims',
                     case when p is null then '' else json_build_object('sub', p, 'role', 'authenticated')::text end, true);
  if p_role <> 'owner' then execute format('set local role %I', p_role); end if;
end $f$;

-- does this statement fail? returns the error message, or null when it ran
create or replace function pg_temp.err(p_sql text) returns text language plpgsql as $f$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlerrm;
end $f$;

-- one result line; kept in a setting-free temp array so the rollback below cannot remove it
create or replace function pg_temp.line(p_test text, p_ok boolean, p_detail text default '') returns jsonb
language sql immutable as $f$
  select jsonb_build_array(jsonb_build_object('test', p_test, 'ok', coalesce(p_ok, false), 'detail', coalesce(p_detail, '')));
$f$;

-- the helpers are called while acting as anon / a member (new functions have no execute right by default)
grant execute on function pg_temp.act(uuid, text), pg_temp.err(text), pg_temp.line(text, boolean, text) to anon, authenticated;

do $$
declare
  res    jsonb := '[]';          -- plpgsql variables survive the rollback of the inner block
  u_m    uuid := (select id from public.profiles where email = 'fd.test.member@example.com');
  u_o    uuid := (select id from public.profiles where email = 'fd.test.other@example.com');
  u_a    uuid := (select id from public.profiles where email = 'fd.test.admin@example.com');
  u_a2   uuid := (select id from public.profiles where email = 'fd.test.admin2@example.com');
  u_s    uuid := (select id from public.profiles where email = 'fd.test.super@example.com');
  u_p    uuid := (select id from public.profiles where email = 'fd.test.pending3@example.com');
  month  date := date_trunc('month', current_date)::date;
  d1 uuid; d2 uuid; d3 uuid; d4 uuid; n1 uuid;
  n_admins int; n_active int; n int; m int; k int; j jsonb; e text; e2 text; ids uuid[]; i int;
begin
  begin
    delete from public.notifications;
    select count(*) into n_admins from public.profiles where status = 'active' and role in ('admin', 'super_admin');
    select count(*) into n_active from public.profiles where status = 'active';

    ------------------------------------------------------------ 1) member submits a deposit
    perform pg_temp.act(u_m);
    insert into public.deposits (member_id, period_month, kind, amount, method, status, note)
    values (u_m, month, 'monthly', 3000, 'cash', 'pending', 'private note') returning id into d1;
    perform pg_temp.act(null, 'owner');

    select count(*), count(*) filter (where p.status = 'active' and p.role in ('admin', 'super_admin') and x.type = 'deposit_submitted')
      into n, m
      from public.notifications x join public.profiles p on p.id = x.recipient_id where x.entity_id = d1;
    res := res || pg_temp.line('submit: one row for every active admin, nobody else', n = n_admins and m = n_admins,
                               format('%s rows, %s active admins', n, n_admins));
    select data into j from public.notifications where entity_id = d1 limit 1;
    res := res || pg_temp.line('submit: data holds only name and amount (no note, receipt, phone)',
                               (select array_agg(x order by x) from jsonb_object_keys(j) x) = array['amount', 'member_name', 'member_name_bn'],
                               j::text);

    ------------------------------------------------------------ 2) anon
    perform pg_temp.act(null, 'anon');
    e  := pg_temp.err('select * from public.notifications');
    e2 := pg_temp.err('select public.mark_notifications_read()');
    perform pg_temp.act(null, 'owner');
    res := res || pg_temp.line('anon: cannot read notifications', e ~ 'permission denied', coalesce(e, 'allowed'));
    res := res || pg_temp.line('anon: cannot run mark_notifications_read', e2 ~ 'permission denied', coalesce(e2, 'allowed'));

    ------------------------------------------------------------ 3) approve: the member only, once
    perform pg_temp.act(u_a);
    update public.deposits set status = 'approved' where id = d1 and status = 'pending';
    e := pg_temp.err(format('update public.deposits set status = %L where id = %L', 'approved', d1));
    perform pg_temp.act(null, 'owner');
    select count(*), count(*) filter (where recipient_id = u_m and type = 'deposit_approved') into n, m
      from public.notifications where event_key = 'deposit:' || d1 || ':decided';
    res := res || pg_temp.line('approve twice: exactly one row, for that member only', n = 1 and m = 1 and e is not null,
                               format('%s row(s); second approval: %s', n, e));

    ------------------------------------------------------------ 4) reject: the reason is kept
    perform pg_temp.act(u_o);
    insert into public.deposits (member_id, period_month, kind, amount, method, status)
    values (u_o, month, 'monthly', 4500, 'cash', 'pending') returning id into d2;
    perform pg_temp.act(u_a);
    update public.deposits set status = 'rejected', reject_reason = 'wrong month' where id = d2;
    perform pg_temp.act(null, 'owner');
    select data into j from public.notifications where recipient_id = u_o and type = 'deposit_rejected' and entity_id = d2;
    res := res || pg_temp.line('reject: the member gets amount and reason',
                               j ->> 'reason' = 'wrong month' and (j ->> 'amount')::numeric = 4500, coalesce(j::text, 'no row'));

    ------------------------------------------------------------ 5) another member's rows
    select array_agg(id) into ids from public.notifications where recipient_id = u_o;
    perform pg_temp.act(u_m);
    select count(*) filter (where recipient_id <> u_m), count(*) filter (where entity_id = d2) into n, m from public.notifications;
    res := res || pg_temp.line('member A cannot read B''s rows', n = 0 and m = 0, format('%s other rows, %s of B''s deposit', n, m));
    update public.notifications set read_at = now() where recipient_id = u_o;
    get diagnostics n = row_count;
    m := public.mark_notifications_read(ids);
    perform pg_temp.act(null, 'owner');
    select count(*) into k from public.notifications where id = any (ids) and read_at is not null;
    res := res || pg_temp.line('member A cannot mark B''s rows read (update or RPC)', n = 0 and m = 0 and k = 0,
                               format('update %s, rpc %s, changed %s', n, m, k));

    perform pg_temp.act(u_m);
    e  := pg_temp.err(format('insert into public.notifications (recipient_id, type, event_key, entity_type, entity_id) values (%L, %L, %L, %L, %L)',
                             u_o, 'deposit_approved', 'fake', 'deposit', d1));
    e2 := pg_temp.err('delete from public.notifications');
    res := res || pg_temp.line('member: cannot insert or delete',
                               e ~ 'permission denied' and e2 ~ 'permission denied', coalesce(e, 'insert allowed') || ' / ' || coalesce(e2, 'delete allowed'));
    e := pg_temp.err(format('update public.notifications set recipient_id = %L', u_o));
    e2 := pg_temp.err($q$update public.notifications set data = '{}'$q$);
    res := res || pg_temp.line('member: can change no column but read_at',
                               e ~ 'permission denied' and e2 ~ 'permission denied', coalesce(e, 'allowed') || ' / ' || coalesce(e2, 'allowed'));
    m := public.mark_notifications_read();
    select count(*) into n from public.notifications where read_at is null;
    res := res || pg_temp.line('mark all: own rows become read', m >= 1 and n = 0, format('%s marked, %s unread left', m, n));
    perform pg_temp.act(null, 'owner');

    ------------------------------------------------------------ 6) an admin who stops being admin
    perform pg_temp.act(u_a2);
    select count(*) into n from public.notifications where type = 'deposit_submitted';
    perform pg_temp.act(null, 'owner');
    update public.profiles set role = 'member' where id = u_a2;
    perform pg_temp.act(u_a2);
    select count(*) into m from public.notifications where type = 'deposit_submitted';
    perform pg_temp.act(null, 'owner');
    update public.profiles set role = 'admin' where id = u_a2;
    res := res || pg_temp.line('demoted admin no longer sees other members'' deposit amounts', n > 0 and m = 0,
                               format('before %s, after %s', n, m));

    ------------------------------------------------------------ 7) entries that must stay silent
    perform pg_temp.act(u_s);
    insert into public.deposits (member_id, period_month, kind, amount, method, status, note)
    values (u_m, month, 'monthly', 100, 'cash', 'approved', 'manual entry') returning id into d3;
    perform pg_temp.act(null, 'owner');
    select count(*) into n from public.notifications where entity_id = d3;
    res := res || pg_temp.line('a deposit entered directly as approved notifies nobody', n = 0, n::text);

    ------------------------------------------------------------ 8) notices
    delete from public.notifications;
    perform pg_temp.act(u_a);
    insert into public.notices (title, body) values ('Meeting', 'Friday') returning id into n1;
    perform pg_temp.act(null, 'owner');
    select count(*), count(*) filter (where recipient_id = u_a) into n, m
      from public.notifications where entity_id = n1 and type = 'notice_posted';
    res := res || pg_temp.line('notice: every active member except the author', n = n_active - 1 and m = 0,
                               format('%s rows, %s active, author %s', n, n_active, m));
    select count(*) into n from public.notifications x join public.profiles p on p.id = x.recipient_id where p.status = 'pending';
    perform pg_temp.act(u_p);
    select count(*) into m from public.notifications;
    perform pg_temp.act(null, 'owner');
    res := res || pg_temp.line('pending members get and see nothing', n = 0 and m = 0, format('%s rows, %s visible', n, m));

    perform pg_temp.act(u_a);
    update public.notices set pinned = true where id = n1;
    perform pg_temp.act(null, 'owner');
    select count(*) into n from public.notifications where entity_id = n1 and type <> 'notice_posted';
    res := res || pg_temp.line('pinning is not an edit', n = 0, n::text);

    for i in 1 .. 3 loop
      perform pg_temp.act(u_m);
      perform public.mark_notifications_read();
      perform pg_temp.act(u_a);
      update public.notices set title = 'Meeting ' || i, body = 'Saturday ' || i where id = n1;
    end loop;
    perform pg_temp.act(null, 'owner');
    select count(*), count(distinct recipient_id) into n, m from public.notifications where entity_id = n1;
    select count(*) into k from public.notifications
     where entity_id = n1 and type = 'notice_updated' and read_at is null and data ->> 'title' = 'Meeting 3';
    res := res || pg_temp.line('edit 3 times: one row per user, unread again, newest title',
                               n = n_active - 1 and m = n and k = n, format('%s rows, %s users, %s updated+unread', n, m, k));

    perform pg_temp.act(u_a);
    delete from public.notices where id = n1;
    perform pg_temp.act(null, 'owner');
    select count(*) into n from public.notifications where entity_id = n1;
    res := res || pg_temp.line('deleting a notice removes its notifications', n = 0, n::text);

    ------------------------------------------------------------ 9) retention
    delete from public.notifications;
    insert into public.notifications (recipient_id, type, event_key, entity_type, entity_id, created_at, read_at)
    select u_m, 'notice_posted', v.key, 'notice', gen_random_uuid(), now() - v.age, case when v.is_read then now() end
      from (values ('read-100d', interval '100 days', true), ('unread-100d', interval '100 days', false),
                   ('unread-200d', interval '200 days', false), ('read-10d', interval '10 days', true)) v(key, age, is_read);
    update public.notification_cleanup set ran_at = '-infinity';
    perform pg_temp.act(u_o);
    perform public.mark_notifications_read();
    perform pg_temp.act(null, 'owner');
    select string_agg(event_key, ',' order by event_key) into e from public.notifications;
    res := res || pg_temp.line('retention: read > 90 days and anything > 180 days are deleted', e = 'read-10d,unread-100d', e);
    insert into public.notifications (recipient_id, type, event_key, entity_type, entity_id, created_at)
    values (u_m, 'notice_posted', 'old-again', 'notice', gen_random_uuid(), now() - interval '200 days');
    perform pg_temp.act(u_o);
    perform public.mark_notifications_read();
    perform pg_temp.act(null, 'owner');
    select count(*) into n from public.notifications where event_key = 'old-again';
    res := res || pg_temp.line('retention: runs at most once a day', n = 1, n::text);

    ------------------------------------------------------------ 10) a broken notification never blocks anything
    delete from public.notifications;
    alter table public.notifications add constraint t020_always_fails check (false) not valid;
    perform pg_temp.act(u_m);
    e := pg_temp.err(format($q$insert into public.deposits (member_id, period_month, kind, amount, method, status)
                              values (%L, %L, 'monthly', 777, 'cash', 'pending')$q$, u_m, month));
    perform pg_temp.act(null, 'owner');
    select id into d4 from public.deposits where member_id = u_m and amount = 777;
    perform pg_temp.act(u_a);
    e2 := pg_temp.err(format('update public.deposits set status = %L where id = %L', 'approved', d4));
    perform pg_temp.act(null, 'owner');
    select count(*) into n from public.deposits where id = d4 and status = 'approved';
    select count(*) into m from public.member_ledger where source_type = 'deposit' and source_id = d4;
    select count(*) into k from public.notifications;
    res := res || pg_temp.line('broken trigger: deposit and approval still go through, ledger posted',
                               e is null and e2 is null and n = 1 and m = 1 and k = 0,
                               format('insert: %s; approve: %s; ledger rows %s; notifications %s', coalesce(e, 'ok'), coalesce(e2, 'ok'), m, k));
    perform pg_temp.act(u_a);
    e := pg_temp.err($q$insert into public.notices (title, body) values ('Broken', 'x')$q$);
    e2 := pg_temp.err($q$update public.notices set title = 'Broken 2' where title = 'Broken'$q$);
    perform pg_temp.act(null, 'owner');
    res := res || pg_temp.line('broken trigger: a notice can still be posted and edited', e is null and e2 is null,
                               coalesce(e, 'ok') || ' / ' || coalesce(e2, 'ok'));

    raise exception using errcode = 'P0097', message = 'rollback the tests';
  exception
    when sqlstate 'P0097' then null;
    when others then
      res := res || pg_temp.line('the test script itself ran to the end', false, sqlerrm);
  end;
  execute 'reset role';

  insert into t020_results (test, result, detail)
  select x ->> 'test', case when (x ->> 'ok')::boolean then 'PASS' else 'FAIL' end, x ->> 'detail'
    from jsonb_array_elements(res) x;
end $$;

select test, result, detail from t020_results order by n;
