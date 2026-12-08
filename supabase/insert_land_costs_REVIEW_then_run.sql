-- =====================================================================
-- Real data for the first land purchase. Run ONCE, in the SQL Editor, AFTER 019.
-- Not a migration and not part of production_setup.sql.
-- It writes only investment_details (1 row) and investment_cost_items (4 rows).
-- Everything is one transaction: any problem means nothing is saved.
-- =====================================================================
do $$
declare
  v_inv constant uuid := '3cbe9877-e3f4-4078-ad7c-ae6b5c2938d9';
begin
  perform 1 from public.investments
    where id = v_inv and purchase_date = date '2025-12-09'
      and cost = 1125000 and capitalized_costs = 116000
    for update;
  if not found then
    raise exception 'STOP: the investment is not there or its date / amounts are different.';
  end if;
  if exists (select 1 from public.investment_details    where investment_id = v_inv)
     or exists (select 1 from public.investment_cost_items where investment_id = v_inv) then
    raise exception 'STOP: this investment already has details or cost lines.';
  end if;

  insert into public.investment_details (investment_id, title_bn, area_value, area_unit, area_note, location, seller_name)
  values (v_inv, 'জমি ক্রয', 9, 'শতাংশ', '৪.৫ কড়া', null, null);

  insert into public.investment_cost_items (investment_id, label_bn, label_en, amount, sort_order)
  values (v_inv, 'বিক্রেতাকে নগদ', 'Cash to seller',    1125000, 1),
         (v_inv, 'দলিল খরচ',       'Deed (dolil)',       113500, 2),
         (v_inv, 'দলিলের নকল',     'Deed copy (nokol)',    2000, 3),
         (v_inv, 'অন্যান্য',        'Other costs',           500, 4);
end $$;

-- look at the result (4 lines, total 1241000.00 on every line)
select c.sort_order, c.label_bn, c.amount, sum(c.amount) over () as total
  from public.investment_cost_items c
 where c.investment_id = '3cbe9877-e3f4-4078-ad7c-ae6b5c2938d9' and not c.is_deleted
 order by c.sort_order;
