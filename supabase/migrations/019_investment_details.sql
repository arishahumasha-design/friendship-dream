-- =====================================================================
-- 019_investment_details.sql  (run AFTER 018)
--
-- Display-only details of an investment. It changes NO money logic: no row of investments,
-- deposits, expenses, money_requests or the ledger is written, and investments_guard stays as it is.
--
--   investment_details     one row per investment: Bengali title, area, location, seller.
--   investment_cost_items  what the total was spent on (numeric(14,2), soft delete only).
--
--   - active members read; anon and pending members read nothing;
--   - details: active admins / super admins can insert and update;
--   - cost lines: written ONLY through save_investment_costs() (admins), one transaction;
--   - whenever cost lines are written, the active lines must add up to cost + capitalized_costs
--     (checked by the RPC, and again at commit by a deferred constraint trigger on the lines);
--   - there is deliberately NO check on public.investments: a later change of the total is never
--     blocked here; the page shows a "does not match" notice until the list is updated;
--   - every change is written to audit_log (existing audit_row trigger).
-- Nothing at all is added to or changed on public.investments.
-- A self-check at the end stops the migration if anything is not as described.
-- Safe to run more than once.
-- =====================================================================


create table if not exists public.investment_details (
  id            uuid          primary key default gen_random_uuid(),
  investment_id uuid          not null unique references public.investments (id),
  title_bn      text          not null check (char_length(btrim(title_bn)) between 1 and 120),
  area_value    numeric(10,3) check (area_value > 0),
  area_unit     text          not null default 'শতাংশ' check (char_length(btrim(area_unit)) between 1 and 30),
  area_note     text          check (char_length(area_note) <= 100),   -- free text, never converted
  location      text          check (char_length(location) <= 200),
  seller_name   text          check (char_length(seller_name) <= 120),
  created_by    uuid          references public.profiles (id),
  created_at    timestamptz   not null default now(),
  updated_by    uuid          references public.profiles (id),
  updated_at    timestamptz   not null default now()
);

create table if not exists public.investment_cost_items (
  id            uuid          primary key default gen_random_uuid(),
  investment_id uuid          not null references public.investments (id),
  label_bn      text          not null check (char_length(btrim(label_bn)) between 1 and 120),
  label_en      text          check (char_length(label_en) <= 120),
  amount        numeric(14,2) not null check (amount > 0),
  sort_order    integer       not null default 0,
  note          text          check (char_length(note) <= 300),
  is_deleted    boolean       not null default false,
  created_by    uuid          references public.profiles (id),
  created_at    timestamptz   not null default now(),
  updated_by    uuid          references public.profiles (id),
  updated_at    timestamptz   not null default now()
);
create index if not exists investment_cost_items_idx
  on public.investment_cost_items (investment_id, is_deleted, sort_order);

-- ---------- history fields are set by the database ----------
create or replace function public.investment_detail_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := clock_timestamp();
    new.created_by := auth.uid();
  else
    new.id            := old.id;
    new.investment_id := old.investment_id;
    new.created_at    := old.created_at;
    new.created_by    := old.created_by;
  end if;
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end $$;

drop trigger if exists investment_details_stamp on public.investment_details;
create trigger investment_details_stamp before insert or update on public.investment_details
  for each row execute function public.investment_detail_stamp();
drop trigger if exists investment_cost_items_stamp on public.investment_cost_items;
create trigger investment_cost_items_stamp before insert or update on public.investment_cost_items
  for each row execute function public.investment_detail_stamp();

-- ---------- cost lines are never hard deleted ----------
create or replace function public.investment_cost_items_keep() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Cost lines are never deleted: mark them as deleted instead.' using errcode = '42501';
end $$;

drop trigger if exists investment_cost_items_no_delete on public.investment_cost_items;
create trigger investment_cost_items_no_delete before delete on public.investment_cost_items
  for each row execute function public.investment_cost_items_keep();
drop trigger if exists investment_cost_items_no_truncate on public.investment_cost_items;
create trigger investment_cost_items_no_truncate before truncate on public.investment_cost_items
  for each statement execute function public.investment_cost_items_keep();

-- ---------- written lines must equal the investment total, checked at COMMIT ----------
-- Fires only when lines are written. Removing every line is refused too.
create or replace function public.investment_costs_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_inv uuid; v_total numeric; v_sum numeric; v_lines bigint;
begin
  if tg_op = 'DELETE' then
    v_inv := old.investment_id;
  else
    v_inv := new.investment_id;
  end if;

  select i.cost + i.capitalized_costs into v_total from public.investments i where i.id = v_inv;
  select count(*), coalesce(sum(c.amount) filter (where not c.is_deleted), 0)
    into v_lines, v_sum
    from public.investment_cost_items c where c.investment_id = v_inv;

  if v_lines > 0 and v_sum is distinct from v_total then
    raise exception 'Cost lines add up to %, but the investment total is %.', v_sum, v_total
      using errcode = '23514';
  end if;
  return null;
end $$;

drop trigger if exists investment_cost_items_total on public.investment_cost_items;
create constraint trigger investment_cost_items_total
  after insert or update or delete on public.investment_cost_items
  deferrable initially deferred
  for each row execute function public.investment_costs_check();

-- ---------- audit ----------
drop trigger if exists audit_investment_details on public.investment_details;
create trigger audit_investment_details after insert or update or delete on public.investment_details
  for each row execute function public.audit_row();
drop trigger if exists audit_investment_cost_items on public.investment_cost_items;
create trigger audit_investment_cost_items after insert or update or delete on public.investment_cost_items
  for each row execute function public.audit_row();

-- ---------- the only way the app writes cost lines ----------
-- p_items: the WHOLE list, in display order:
--   [{ "id": uuid | null, "label_bn": text, "label_en": text | null, "amount": "1234.50", "note": text | null }]
-- Lines with an id are updated, lines without one are added, active lines left out are soft deleted.
-- p_expected: the newest updated_at (removed lines included) the editor was looking at, passed back
-- as the EXACT string the database returned (microseconds); null when there were no lines.
create or replace function public.save_investment_costs(p_investment uuid, p_items jsonb, p_expected timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_total numeric;
  v_sum   numeric := 0;
  v_seen  uuid[]  := '{}';
  v_n     integer := 0;
  v_item  jsonb;
  v_id    uuid;
  v_bn    text;
  v_en    text;
  v_note  text;
  v_amt   numeric(14,2);
begin
  perform public.require_admin();

  -- one editor at a time: everybody else waits here until this transaction ends
  select i.cost + i.capitalized_costs into v_total
    from public.investments i where i.id = p_investment for update;
  if not found then raise exception 'Investment not found.'; end if;

  if p_expected is distinct from
     (select max(c.updated_at) from public.investment_cost_items c where c.investment_id = p_investment) then
    raise exception 'The cost list was changed by someone else. Reload and try again.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Give between 1 and 50 cost lines.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_n    := v_n + 1;
    v_bn   := btrim(coalesce(v_item ->> 'label_bn', ''));
    v_en   := nullif(btrim(coalesce(v_item ->> 'label_en', '')), '');
    v_note := nullif(btrim(coalesce(v_item ->> 'note', '')), '');
    if v_bn = '' then raise exception 'Every cost line needs a name.'; end if;
    -- no silent rounding: at most 2 decimals, more than 0
    if coalesce(v_item ->> 'amount', '') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' then
      raise exception 'Every cost line needs an amount with at most 2 decimals.';
    end if;
    v_amt := (v_item ->> 'amount')::numeric;
    if v_amt <= 0 then raise exception 'Every amount must be more than 0.'; end if;
    v_sum := v_sum + v_amt;

    v_id := nullif(v_item ->> 'id', '')::uuid;
    if v_id is null then
      insert into public.investment_cost_items (investment_id, label_bn, label_en, amount, sort_order, note)
      values (p_investment, v_bn, v_en, v_amt, v_n, v_note)
      returning id into v_id;
    else
      if v_id = any (v_seen) or not exists (
           select 1 from public.investment_cost_items c
            where c.id = v_id and c.investment_id = p_investment and not c.is_deleted) then
        raise exception 'The cost list was changed by someone else. Reload and try again.';
      end if;
      -- unchanged lines are left alone, so the history shows only real changes
      update public.investment_cost_items c
         set label_bn = v_bn, label_en = v_en, amount = v_amt, sort_order = v_n, note = v_note
       where c.id = v_id
         and (c.label_bn, c.label_en, c.amount, c.sort_order, c.note)
             is distinct from (v_bn, v_en, v_amt, v_n, v_note);
    end if;
    v_seen := v_seen || v_id;
  end loop;

  if v_sum <> v_total then
    raise exception 'Cost lines add up to %, but the investment total is %.', v_sum, v_total
      using errcode = '23514';
  end if;

  update public.investment_cost_items c
     set is_deleted = true
   where c.investment_id = p_investment and not c.is_deleted and not (c.id = any (v_seen));
end $$;

-- "last changed by ... on ..." for members (they cannot read other members' profiles)
create or replace function public.investment_costs_last_change(p_investment uuid)
returns table (changed_at timestamptz, changed_by_name text)
language sql stable security definer set search_path = '' as $$
  select c.updated_at, p.full_name
    from public.investment_cost_items c
    left join public.profiles p on p.id = c.updated_by
   where c.investment_id = p_investment and public.is_active_member()
   order by c.updated_at desc
   limit 1;
$$;

-- ---------- privileges ----------
revoke all on function public.investment_detail_stamp()    from public, anon, authenticated, service_role;
revoke all on function public.investment_cost_items_keep() from public, anon, authenticated, service_role;
revoke all on function public.investment_costs_check()     from public, anon, authenticated, service_role;
revoke all on function public.save_investment_costs(uuid, jsonb, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.investment_costs_last_change(uuid)              from public, anon, authenticated, service_role;
grant execute on function public.save_investment_costs(uuid, jsonb, timestamptz) to authenticated;   -- admins only (checked inside)
grant execute on function public.investment_costs_last_change(uuid)              to authenticated;   -- active members (checked inside)

revoke all on public.investment_details, public.investment_cost_items from public, anon, authenticated, service_role;
grant select, insert, update on public.investment_details    to authenticated;
grant select                 on public.investment_cost_items to authenticated;

-- ---------- RLS ----------
alter table public.investment_details    enable row level security;
alter table public.investment_cost_items enable row level security;

drop policy if exists investment_details_select on public.investment_details;
drop policy if exists investment_details_insert on public.investment_details;
drop policy if exists investment_details_update on public.investment_details;
create policy investment_details_select on public.investment_details for select to authenticated
  using (public.is_active_member());
create policy investment_details_insert on public.investment_details for insert to authenticated
  with check (public.is_admin());
create policy investment_details_update on public.investment_details for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- members see the active lines; admins also see removed ones. No write policy on purpose.
drop policy if exists investment_cost_items_select on public.investment_cost_items;
create policy investment_cost_items_select on public.investment_cost_items for select to authenticated
  using (public.is_active_member() and (not is_deleted or public.is_admin()));

-- ---------- prove it ----------
do $$
declare t text; v text;
begin
  foreach t in array array['public.investment_details', 'public.investment_cost_items'] loop
    if not (select relrowsecurity from pg_class where oid = t::regclass) then
      raise exception '019 check failed: RLS is off on %', t;
    end if;
    if has_table_privilege('anon', t, 'select, insert, update, delete, truncate, references, trigger')
       or has_any_column_privilege('anon', t, 'select, insert, update, references') then
      raise exception '019 check failed: anon has access to %', t;
    end if;
  end loop;

  if has_table_privilege('authenticated', 'public.investment_cost_items', 'insert, update, delete, truncate') then
    raise exception '019 check failed: cost lines can be written without save_investment_costs()';
  end if;
  if has_function_privilege('anon', 'public.save_investment_costs(uuid, jsonb, timestamptz)', 'execute')
     or has_function_privilege('anon', 'public.investment_costs_last_change(uuid)', 'execute') then
    raise exception '019 check failed: anon can run a cost function';
  end if;

  select string_agg(w.name, ', ') into v
    from (values ('investment_details_stamp',          'public.investment_details'),
                 ('audit_investment_details',          'public.investment_details'),
                 ('investment_cost_items_stamp',       'public.investment_cost_items'),
                 ('investment_cost_items_no_delete',   'public.investment_cost_items'),
                 ('investment_cost_items_no_truncate', 'public.investment_cost_items'),
                 ('audit_investment_cost_items',       'public.investment_cost_items'),
                 ('investment_cost_items_total',       'public.investment_cost_items')) as w(name, rel)
   where not exists (select 1 from pg_trigger g where g.tgname = w.name and g.tgrelid = w.rel::regclass);
  if v is not null then raise exception '019 check failed: missing triggers: %', v; end if;

  if not exists (select 1 from pg_trigger
                  where tgname = 'investment_cost_items_total'
                    and tgrelid = 'public.investment_cost_items'::regclass
                    and tgdeferrable and tginitdeferred) then
    raise exception '019 check failed: the total check is not deferred';
  end if;

  raise notice '019 ok: investment details and cost lines ready';
end $$;
