-- 044: Admin can exchange a POS bill with no day limit.
-- Run once in the Supabase SQL editor. Safe to re-run.
--
-- Staff and managers still use the 2-day shop window. An admin login skips
-- that check in the database, so a client cannot fake a longer window.

drop function if exists public.exchange_pos_order(uuid, jsonb, jsonb, text, uuid, jsonb, jsonb, integer, jsonb);
drop function if exists public.exchange_pos_order(uuid, jsonb, jsonb, text, uuid, jsonb, jsonb, integer, jsonb, numeric);

create function public.exchange_pos_order(
  p_original_order_id uuid,
  p_returns jsonb,
  p_new_items jsonb,
  p_payment_method text,
  p_sales_person_id uuid default null,
  p_cash_received jsonb default null,
  p_cash_change jsonb default null,
  p_window_days integer default 2,
  p_shipping jsonb default null,
  p_cash_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source text;
  v_created timestamptz;
  v_shop_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_bill_day date;
  v_window integer := coalesce(p_window_days, 2);
  v_ret jsonb;
  v_variant uuid;
  v_qty integer;
  v_avail integer;
  v_unit numeric;
  v_credit numeric := 0;
  v_debit numeric;
  v_due numeric;
  v_order_id uuid;
  v_sales_person_id uuid;
  v_sales_name text;
  v_ids uuid[];
  v_name text;
  v_phone text;
  v_tender jsonb;
  v_cash_due numeric;
begin
  if not public.is_staff() then
    raise exception 'Staff sign-in required to exchange a bill.' using errcode = '42501';
  end if;

  if not public.is_admin() then
    if v_window < 0 or v_window > 30 then
      raise exception 'Exchange window must be between 0 and 30 days.' using errcode = 'PT400';
    end if;
  end if;

  if p_returns is null or jsonb_typeof(p_returns) <> 'array' or jsonb_array_length(p_returns) = 0 then
    raise exception 'Pick at least one piece to bring back.' using errcode = 'PT400';
  end if;

  perform public._validate_order_lines(p_new_items);

  select c.customer_name, c.customer_phone
    into v_name, v_phone
  from public._pos_customer_from_shipping(p_shipping) c;

  select source, created_at into v_source, v_created
  from public.orders
  where id = p_original_order_id
  for update;

  if not found then
    raise exception 'Original bill not found.' using errcode = 'PT404';
  end if;
  if v_source <> 'POS' then
    raise exception 'Only a POS bill can be exchanged here.' using errcode = 'PT400';
  end if;

  v_bill_day := (v_created at time zone 'Asia/Kolkata')::date;
  if not public.is_admin() and v_shop_today > v_bill_day + v_window then
    raise exception 'Exchange period is % day(s). This bill is from % and can no longer be exchanged.',
      v_window, to_char(v_bill_day, 'DD Mon YYYY')
      using errcode = 'PT400';
  end if;

  if p_sales_person_id is not null then
    select sp.id, sp.name into v_sales_person_id, v_sales_name
    from public.sales_people sp
    where sp.id = p_sales_person_id and sp.active;
    if not found then
      raise exception 'That salesperson is not available. Pick someone from the list.'
        using errcode = 'PT400';
    end if;
  elsif exists (select 1 from public.sales_people where active) then
    raise exception 'Choose who attended this customer.' using errcode = 'PT400';
  end if;

  select array_agg(distinct id) into v_ids
  from (
    select (e->>'variant_id')::uuid as id from jsonb_array_elements(p_returns) e
    union
    select (e->>'variant_id')::uuid from jsonb_array_elements(p_new_items) e
  ) x;

  perform 1
  from public.product_variants
  where id = any (v_ids)
  order by id
  for update;

  for v_ret in select * from jsonb_array_elements(p_returns) loop
    if jsonb_typeof(v_ret) <> 'object'
       or coalesce(v_ret->>'variant_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(jsonb_typeof(v_ret->'quantity'), '') <> 'number'
       or (v_ret->>'quantity') !~ '^[1-9][0-9]{0,5}$'
    then
      raise exception 'Each return needs a variant and a quantity of 1+.' using errcode = 'PT400';
    end if;
  end loop;

  for v_variant, v_qty in
    select (e->>'variant_id')::uuid, sum((e->>'quantity')::int)::integer
    from jsonb_array_elements(p_returns) e
    group by 1
  loop
    select a.available, a.price_at_purchase
      into v_avail, v_unit
    from public.pos_exchange_availability(p_original_order_id) a
    where a.variant_id = v_variant;

    if v_avail is null then
      raise exception 'That size is not on the original bill.' using errcode = 'PT400';
    end if;
    if v_qty > v_avail then
      raise exception 'Only % of that size can still be exchanged on this bill.', v_avail
        using errcode = 'PT409';
    end if;

    v_credit := v_credit + round(v_unit * v_qty, 2);
  end loop;

  insert into public.orders (
    total_amount, payment_method, source,
    customer_name, customer_phone,
    sales_person_id, attended_by_name, exchange_of
  )
  values (
    0, p_payment_method, 'POS',
    v_name, v_phone,
    v_sales_person_id, v_sales_name, p_original_order_id
  )
  returning id into v_order_id;

  v_debit := public._apply_order_lines(v_order_id, p_new_items, true);
  update public.orders set total_amount = v_debit where id = v_order_id;

  v_due := round(v_debit - v_credit, 2);
  if v_due < 0 then
    raise exception
      'No cash refund on exchange. New items are ₹%; credit is ₹%. Pick items worth at least the credit.'
      , to_char(v_debit, 'FM9999990.00'), to_char(v_credit, 'FM9999990.00')
      using errcode = 'PT400';
  end if;

  for v_variant, v_qty in
    select (e->>'variant_id')::uuid, sum((e->>'quantity')::int)::integer
    from jsonb_array_elements(p_returns) e
    group by 1
  loop
    select (sum(oi.price_at_purchase * oi.quantity) / sum(oi.quantity))::numeric(12,2)
      into v_unit
    from public.order_items oi
    where oi.order_id = p_original_order_id and oi.variant_id = v_variant;

    update public.product_variants
       set stock_quantity = stock_quantity + v_qty,
           updated_at = now()
     where id = v_variant;

    insert into public.pos_exchange_returns (
      original_order_id, new_order_id, variant_id, quantity, credit_each
    ) values (
      p_original_order_id, v_order_id, v_variant, v_qty, v_unit
    );
  end loop;

  v_tender := public._pos_tender_amounts('POS', p_payment_method, v_due, p_cash_amount);
  v_cash_due := (v_tender->>'cash_due')::numeric;

  update public.orders
     set cash_amount = (v_tender->>'cash_amount')::numeric,
         upi_amount = (v_tender->>'upi_amount')::numeric
   where id = v_order_id;

  if v_cash_due > 0 then
    perform public._record_cash_sale(v_order_id, v_cash_due, p_cash_received, p_cash_change);
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'total_amount', v_debit,
    'credit', v_credit,
    'due', v_due
  );
end;
$$;

revoke all on function public.exchange_pos_order(uuid, jsonb, jsonb, text, uuid, jsonb, jsonb, integer, jsonb, numeric) from public, anon;
grant execute on function public.exchange_pos_order(uuid, jsonb, jsonb, text, uuid, jsonb, jsonb, integer, jsonb, numeric) to authenticated;

notify pgrst, 'reload schema';
