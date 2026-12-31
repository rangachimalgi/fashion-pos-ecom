-- 048: POS and coupon selling prices round to whole rupees.
-- POS bills can be paid by card. Online checkout stays CASH or UPI.
-- Card does not move the cash drawer.
-- Run after 042 and 034. Safe to re-run.

-- ---------------------------------------------------------------------------
-- POS line prices: whole rupees. Discount cap and margin floor use the same
-- rounding, so 10% off ₹459 is ₹413 and still allowed for staff.
-- ---------------------------------------------------------------------------
create or replace function public._apply_order_lines(
  p_order_id uuid,
  p_items jsonb,
  p_custom_prices boolean,
  p_grandfathered jsonb default null
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line jsonb;
  v_ids uuid[];
  v_locked int;
  v_variant_id uuid;
  v_qty int;
  v_price numeric;
  v_mrp numeric;
  v_cost numeric;
  v_cost_snapshot numeric;
  v_kept_cost numeric;
  v_floor numeric;
  v_cap_price numeric;
  v_below_cap boolean;
  v_below_floor boolean;
  v_name text;
  v_stock numeric;
  v_total numeric := 0;
  v_role text := public.staff_role();
  v_cap numeric := public.discount_cap_percent(public.staff_role());
  v_admin boolean := public.is_admin();
begin
  perform public._validate_order_lines(p_items);

  select array_agg(distinct (e->>'variant_id')::uuid)
    into v_ids
  from jsonb_array_elements(p_items) e;

  perform 1
  from public.product_variants
  where id = any (v_ids)
  order by id
  for update;
  get diagnostics v_locked = row_count;

  if v_locked <> cardinality(v_ids) then
    raise exception 'One or more variants were not found' using errcode = 'PT404';
  end if;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_variant_id := (v_line->>'variant_id')::uuid;
    v_qty := (v_line->>'quantity')::int;

    select p.name, p.base_price, p.cost_price
      into v_name, v_mrp, v_cost
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
    where pv.id = v_variant_id;

    if not found then
      raise exception 'Variant is missing its parent product' using errcode = 'PT404';
    end if;

    v_price := v_mrp;
    if p_custom_prices
       and v_line ? 'unit_price'
       and jsonb_typeof(v_line->'unit_price') <> 'null'
    then
      if jsonb_typeof(v_line->'unit_price') <> 'number' then
        raise exception 'Invalid price for %', v_name using errcode = 'PT400';
      end if;
      v_price := round((v_line->>'unit_price')::numeric);
      if v_price < 0 or v_price > v_mrp + 0.01 then
        raise exception 'Invalid price for %', v_name using errcode = 'PT400';
      end if;

      if v_price < v_mrp then
        v_cap_price := round(v_mrp * (1 - v_cap / 100));
        v_below_cap := v_price < v_cap_price;

        -- Admins may discount to any price at or above ₹0 (role cap is 100%).
        -- Everyone else must stay at or above cost + min margin.
        v_floor := case
          when v_admin then null
          when v_cost is null then null
          else round(v_cost * (1 + public.min_margin_percent() / 100))
        end;
        v_below_floor := v_floor is not null and v_price < v_floor;

        if v_below_cap or v_below_floor then
          if not exists (
            select 1
            from jsonb_array_elements(coalesce(p_grandfathered, '[]'::jsonb)) g
            where (g->>'variant_id')::uuid = v_variant_id
              and round((g->>'price')::numeric) = v_price
          ) then
            if v_below_floor then
              raise exception 'Price for % is below the minimum allowed (cost plus % percent margin).',
                v_name, public.min_margin_percent()
                using errcode = 'PT403';
            end if;
            raise exception 'Discount on % is above the % percent limit for your role (%).',
              v_name, v_cap, coalesce(v_role, 'unknown')
              using errcode = 'PT403';
          end if;
        end if;
      end if;
    end if;

    update public.product_variants
       set stock_quantity = stock_quantity - v_qty,
           updated_at = now()
     where id = v_variant_id
       and stock_quantity >= v_qty;

    if not found then
      select stock_quantity into v_stock from public.product_variants where id = v_variant_id;
      raise exception 'Not enough stock for %. Available: %', v_name, v_stock
        using errcode = 'PT409';
    end if;

    -- Cost this piece was sold at: the old bill's snapshot if this line already
    -- existed (edit), otherwise today's cost price.
    v_kept_cost := null;
    select (g->>'cost')::numeric
      into v_kept_cost
    from jsonb_array_elements(coalesce(p_grandfathered, '[]'::jsonb)) g
    where (g->>'variant_id')::uuid = v_variant_id
      and g->>'cost' is not null
    limit 1;
    v_cost_snapshot := coalesce(v_kept_cost, v_cost);

    insert into public.order_items (order_id, variant_id, quantity, price_at_purchase, cost_at_purchase)
    values (p_order_id, v_variant_id, v_qty, v_price, v_cost_snapshot);

    v_total := v_total + v_price * v_qty;
  end loop;

  return round(v_total, 2);
end;
$$;

revoke all on function public._apply_order_lines(uuid, jsonb, boolean, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Coupon lines: whole-rupee unit prices, bill total matches the quoted discount.
-- ---------------------------------------------------------------------------
create or replace function public._apply_coupon(
  p_order_id uuid,
  p_code text,
  p_source text,
  p_phone text
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub numeric;
  v_total numeric;
  v_target numeric;
  v_line_id uuid;
  v_qty int;
  q record;
begin
  select coalesce(sum(price_at_purchase * quantity), 0) into v_sub
  from public.order_items where order_id = p_order_id;

  select * into q from public._coupon_quote(p_code, p_source, v_sub, p_phone, true);

  if q.discount > 0 and v_sub > 0 then
    v_target := greatest(0, round(v_sub - q.discount));

    update public.order_items
       set price_at_purchase = round(price_at_purchase * v_target / v_sub)
     where order_id = p_order_id;

    select coalesce(sum(price_at_purchase * quantity), 0) into v_total
    from public.order_items where order_id = p_order_id;

    if v_total <> v_target then
      select id, quantity into v_line_id, v_qty
      from public.order_items
      where order_id = p_order_id
      order by case when quantity = 1 then 0 else 1 end, id desc
      limit 1;

      if v_qty = 1 then
        update public.order_items
           set price_at_purchase = price_at_purchase + (v_target - v_total)
         where id = v_line_id;
      else
        update public.order_items
           set price_at_purchase = round((price_at_purchase * quantity + (v_target - v_total)) / quantity, 2)
         where id = v_line_id;
      end if;
    end if;
  end if;

  select round(coalesce(sum(price_at_purchase * quantity), 0), 2) into v_total
  from public.order_items where order_id = p_order_id;

  update public.orders
     set coupon_id = q.coupon_id,
         coupon_code = q.code,
         coupon_discount = round(v_sub - v_total, 2)
   where id = p_order_id;

  return v_total;
end;
$$;

revoke all on function public._apply_coupon(uuid, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tender: CARD is POS-only and collects no cash.
-- ---------------------------------------------------------------------------
create or replace function public._pos_tender_amounts(
  p_source text,
  p_payment_method text,
  p_payable numeric,
  p_cash_amount numeric default null
)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_payable numeric := round(coalesce(p_payable, 0), 2);
  v_cash numeric;
  v_upi numeric;
  v_cash_due numeric;
begin
  if p_payment_method is null or p_payment_method not in ('CASH', 'UPI', 'CARD', 'SPLIT') then
    raise exception 'payment_method must be CASH, UPI, CARD, or SPLIT' using errcode = 'PT400';
  end if;

  if p_source = 'ONLINE' and p_payment_method in ('SPLIT', 'CARD') then
    raise exception 'Online orders are paid by CASH or UPI' using errcode = 'PT400';
  end if;

  if p_payment_method in ('SPLIT', 'CARD') and coalesce(p_source, '') <> 'POS' then
    raise exception 'Card and split payment are only for POS bills' using errcode = 'PT400';
  end if;

  if v_payable <= 0 then
    return jsonb_build_object('cash_amount', 0, 'upi_amount', 0, 'cash_due', 0);
  end if;

  if p_payment_method = 'CASH' then
    v_cash_due := round(v_payable);
    return jsonb_build_object(
      'cash_amount', v_cash_due,
      'upi_amount', 0,
      'cash_due', v_cash_due
    );
  end if;

  if p_payment_method in ('UPI', 'CARD') then
    return jsonb_build_object(
      'cash_amount', 0,
      'upi_amount', case when p_payment_method = 'UPI' then v_payable else 0 end,
      'cash_due', 0
    );
  end if;

  if p_cash_amount is null then
    raise exception 'Enter how much was paid in cash. The rest is UPI.'
      using errcode = 'PT400';
  end if;

  if p_cash_amount <> round(p_cash_amount) then
    raise exception 'Cash on a split bill must be whole rupees.'
      using errcode = 'PT400';
  end if;

  v_cash := round(p_cash_amount);
  if v_cash <= 0 or v_cash >= v_payable then
    raise exception 'Split payment needs some cash and some UPI. Use Cash or UPI if the whole bill is one method.'
      using errcode = 'PT400';
  end if;

  v_upi := round(v_payable - v_cash, 2);
  if v_upi <= 0 then
    raise exception 'Split payment needs some cash and some UPI. Use Cash or UPI if the whole bill is one method.'
      using errcode = 'PT400';
  end if;

  return jsonb_build_object(
    'cash_amount', v_cash,
    'upi_amount', v_upi,
    'cash_due', v_cash
  );
end;
$$;

revoke all on function public._pos_tender_amounts(text, text, numeric, numeric) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- place_order: same as 042, plus CARD on POS.
-- ---------------------------------------------------------------------------
create or replace function public.place_order(
  p_payment_method text,
  p_source text,
  p_items jsonb,
  p_shipping jsonb default null,
  p_sales_person_id uuid default null,
  p_cash_received jsonb default null,
  p_cash_change jsonb default null,
  p_coupon_code text default null,
  p_cash_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_total numeric;
  v_name text;
  v_phone text;
  v_line1 text;
  v_line2 text;
  v_city text;
  v_state text;
  v_pincode text;
  v_sales_person_id uuid;
  v_sales_name text;
  v_coupon text := nullif(upper(btrim(coalesce(p_coupon_code, ''))), '');
  v_discount numeric := 0;
  v_tender jsonb;
  v_cash_due numeric;
begin
  if p_source is null or p_source not in ('ONLINE', 'POS') then
    raise exception 'source must be ONLINE or POS' using errcode = 'PT400';
  end if;

  if p_payment_method is null or p_payment_method not in ('CASH', 'UPI', 'CARD', 'SPLIT') then
    raise exception 'payment_method must be CASH, UPI, CARD, or SPLIT' using errcode = 'PT400';
  end if;
  if p_source = 'ONLINE' and p_payment_method in ('SPLIT', 'CARD') then
    raise exception 'Online orders are paid by CASH or UPI' using errcode = 'PT400';
  end if;

  if p_source = 'POS' and not public.is_staff() then
    raise exception 'Staff sign-in required to post POS bills' using errcode = '42501';
  end if;

  perform public._validate_order_lines(p_items);

  if p_source = 'POS' then
    if p_sales_person_id is not null then
      select sp.id, sp.name
        into v_sales_person_id, v_sales_name
      from public.sales_people sp
      where sp.id = p_sales_person_id and sp.active;
      if not found then
        raise exception 'That salesperson is not available. Pick someone from the list.'
          using errcode = 'PT400';
      end if;
    elsif exists (select 1 from public.sales_people where active) then
      raise exception 'Choose who attended this customer.' using errcode = 'PT400';
    end if;

    select c.customer_name, c.customer_phone
      into v_name, v_phone
    from public._pos_customer_from_shipping(p_shipping) c;
  end if;

  if p_source = 'ONLINE' then
    if p_shipping is null or jsonb_typeof(p_shipping) <> 'object' then
      raise exception 'Add a delivery name, phone, and address.' using errcode = 'PT400';
    end if;

    v_name := btrim(coalesce(p_shipping->>'customer_name', ''));
    v_phone := right(regexp_replace(coalesce(p_shipping->>'customer_phone', ''), '\D', '', 'g'), 10);
    v_line1 := btrim(coalesce(p_shipping->>'address_line1', ''));
    v_line2 := btrim(coalesce(p_shipping->>'address_line2', ''));
    v_city := btrim(coalesce(p_shipping->>'city', ''));
    v_state := btrim(coalesce(p_shipping->>'state', ''));
    v_pincode := btrim(coalesce(p_shipping->>'pincode', ''));

    if char_length(v_name) < 2 then
      raise exception 'Enter the full name for delivery.' using errcode = 'PT400';
    end if;
    if v_phone !~ '^[6-9][0-9]{9}$' then
      raise exception 'Enter a valid 10-digit Indian mobile number.' using errcode = 'PT400';
    end if;
    if char_length(v_line1) < 5 then
      raise exception 'Enter house / street address.' using errcode = 'PT400';
    end if;
    if char_length(v_city) < 2 then
      raise exception 'Enter city.' using errcode = 'PT400';
    end if;
    if char_length(v_state) < 2 then
      raise exception 'Enter state.' using errcode = 'PT400';
    end if;
    if v_pincode !~ '^[0-9]{6}$' then
      raise exception 'Enter a 6-digit pincode.' using errcode = 'PT400';
    end if;
  end if;

  insert into public.orders (
    total_amount, payment_method, source,
    customer_name, customer_phone, address_line1, address_line2, city, state, pincode,
    sales_person_id, attended_by_name
  )
  values (
    0, p_payment_method, p_source,
    v_name, v_phone, v_line1, v_line2, v_city, v_state, v_pincode,
    v_sales_person_id, v_sales_name
  )
  returning id into v_order_id;

  -- A coupon bill is priced from MRP: POS manual discounts do not stack with it.
  v_total := public._apply_order_lines(v_order_id, p_items, p_source = 'POS' and v_coupon is null);

  if v_coupon is not null then
    v_total := public._apply_coupon(v_order_id, v_coupon, p_source, v_phone);
    select coupon_discount into v_discount from public.orders where id = v_order_id;
  end if;

  v_tender := public._pos_tender_amounts(p_source, p_payment_method, v_total, p_cash_amount);
  v_cash_due := (v_tender->>'cash_due')::numeric;

  update public.orders
     set total_amount = v_total,
         cash_amount = (v_tender->>'cash_amount')::numeric,
         upi_amount = (v_tender->>'upi_amount')::numeric
   where id = v_order_id;

  if p_source = 'POS' and v_cash_due > 0 then
    perform public._record_cash_sale(v_order_id, v_cash_due, p_cash_received, p_cash_change);
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'total_amount', v_total,
    'coupon_code', case when v_coupon is null then null else v_coupon end,
    'coupon_discount', v_discount
  );
end;
$$;

revoke all on function public.place_order(text, text, jsonb, jsonb, uuid, jsonb, jsonb, text, numeric) from public, anon;
grant execute on function public.place_order(text, text, jsonb, jsonb, uuid, jsonb, jsonb, text, numeric) to authenticated, service_role;
