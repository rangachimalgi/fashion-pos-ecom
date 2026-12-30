-- 045: Old sales import keeps short codes (A1, A2) and sales returns.
-- Run once in the Supabase SQL editor. Safe to re-run.
-- Requires 040.
--
-- The first import skipped item codes with one letter, and it stored return
-- amounts as sales because the minus sign was dropped. Importing the same
-- file again now rewrites a bill that was already brought in (legacy_key),
-- so a corrected file can replace the wrong lines. Live POS bills are not
-- touched. Stock and the cash drawer are not changed.

create or replace function public.import_legacy_bills(p_bills jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bill jsonb;
  v_line jsonb;
  v_key text;
  v_on date;
  v_payment text;
  v_order uuid;
  v_variant uuid;
  v_product uuid;
  v_qty int;
  v_qty_raw numeric;
  v_net numeric;
  v_unit numeric;
  v_cost numeric;
  v_cost_snapshot numeric;
  v_total numeric;
  v_code text;
  v_bill_lines int;
  v_existed boolean;
  v_imported int := 0;
  v_updated int := 0;
  v_existing int := 0;
  v_lines int := 0;
  v_created int := 0;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import old sales.' using errcode = 'PT403';
  end if;
  if p_bills is null or jsonb_typeof(p_bills) <> 'array' then
    raise exception 'Bills must be a list.' using errcode = 'PT400';
  end if;

  for v_bill in select value from jsonb_array_elements(p_bills)
  loop
    v_key := btrim(coalesce(v_bill->>'key', ''));
    begin
      v_on := nullif(btrim(coalesce(v_bill->>'on', '')), '')::date;
    exception
      when others then
        v_on := null;
    end;
    v_payment := upper(btrim(coalesce(v_bill->>'payment', 'CASH')));
    if v_payment like '%UPI%' or v_payment like '%CARD%' or v_payment like '%ONLINE%'
       or v_payment like '%GPAY%' or v_payment like '%PHONE%' or v_payment like '%NEFT%' then
      v_payment := 'UPI';
    else
      v_payment := 'CASH';
    end if;

    if v_key = '' or v_on is null then
      continue;
    end if;
    if jsonb_array_length(coalesce(v_bill->'lines', '[]'::jsonb)) = 0 then
      continue;
    end if;

    v_order := null;
    v_existed := false;
    select id into v_order from public.orders where legacy_key = v_key;
    if v_order is not null then
      v_existed := true;
      delete from public.order_items where order_id = v_order;
      update public.orders
         set payment_method = v_payment,
             created_at = (v_on::timestamp + time '12:00') at time zone 'Asia/Kolkata',
             total_amount = 0
       where id = v_order;
    else
      begin
        insert into public.orders (total_amount, payment_method, source, created_at, legacy_key)
        values (
          0,
          v_payment,
          'POS',
          (v_on::timestamp + time '12:00') at time zone 'Asia/Kolkata',
          v_key
        )
        returning id into v_order;
      exception
        when unique_violation then
          v_existing := v_existing + 1;
          continue;
      end;
    end if;

    v_total := 0;
    v_bill_lines := 0;

    for v_line in select value from jsonb_array_elements(v_bill->'lines')
    loop
      v_code := upper(btrim(coalesce(v_line->>'code', '')));
      v_qty_raw := coalesce((nullif(v_line->>'qty', ''))::numeric, 0);
      v_qty := greatest(1, round(abs(v_qty_raw))::int);
      v_net := coalesce((nullif(v_line->>'net', ''))::numeric, 0);
      if v_code = '' or v_qty_raw = 0 or v_net = 0 then
        continue;
      end if;
      v_unit := round(v_net / v_qty, 2);
      -- Keep the old bill's net amount to the paisa. Metres such as 1.60
      -- cannot sit in the integer quantity column without rounding.
      if v_unit = 0 or round(v_unit * v_qty, 2) <> round(v_net, 2) then
        v_qty := 1;
        v_unit := round(v_net, 2);
      end if;
      if v_unit = 0 then
        continue;
      end if;

      v_variant := null;
      v_cost := null;
      select pv.id, p.cost_price
        into v_variant, v_cost
      from public.product_variants pv
      join public.products p on p.id = pv.product_id
      where upper(pv.barcode) = v_code
      limit 1;

      if v_variant is null then
        v_product := null;
        begin
          insert into public.products (
            name, brand, base_price, description, pos_only, style_code
          ) values (
            v_code,
            '',
            abs(v_unit),
            'Brought in from an old bill',
            true,
            v_code
          )
          returning id into v_product;

          insert into public.product_variants (
            product_id, size, color, barcode, stock_quantity
          ) values (
            v_product, 'OS', 'Default', v_code, 0
          )
          returning id into v_variant;
          v_cost := null;
          v_created := v_created + 1;
        exception
          when unique_violation then
            delete from public.products where id = v_product;
            select pv.id, p.cost_price
              into v_variant, v_cost
            from public.product_variants pv
            join public.products p on p.id = pv.product_id
            where upper(pv.barcode) = v_code
            limit 1;
        end;
      end if;

      if v_variant is null then
        continue;
      end if;

      -- Returns keep a positive quantity and a negative price. Cost is signed
      -- the same way so profit on Sales & profit reverses with the return.
      v_cost_snapshot := case
        when v_cost is null then null
        when v_net < 0 then -abs(v_cost)
        else v_cost
      end;

      insert into public.order_items (
        order_id, variant_id, quantity, price_at_purchase, cost_at_purchase
      ) values (
        v_order, v_variant, v_qty, v_unit, v_cost_snapshot
      );
      v_total := v_total + round(v_unit * v_qty, 2);
      v_bill_lines := v_bill_lines + 1;
      v_lines := v_lines + 1;
    end loop;

    if v_bill_lines = 0 then
      delete from public.orders where id = v_order;
      continue;
    end if;

    update public.orders
       set total_amount = v_total
     where id = v_order;

    if v_existed then
      v_updated := v_updated + 1;
    else
      v_imported := v_imported + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'imported', v_imported,
    'updated', v_updated,
    'already_there', v_existing,
    'lines', v_lines,
    'items_added', v_created
  );
end;
$$;

revoke all on function public.import_legacy_bills(jsonb) from public;
grant execute on function public.import_legacy_bills(jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';
