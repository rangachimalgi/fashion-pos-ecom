-- 040: Bring bills across from the old software.
-- Run once in the Supabase SQL editor. Safe to re-run.
--
-- The itemwise tax report (Date, Docno, Itemcode, Net Amt) is saved as past
-- POS bills. Stock is not reduced. The cash drawer is not changed.
-- Running the same file again skips a bill that is already saved (legacy_key).
-- A code that is not in the shop yet is added with zero stock so the old bill
-- can still be stored. It stays off the online shop.

alter table public.orders
  add column if not exists legacy_key text;

create unique index if not exists orders_legacy_key_uidx
  on public.orders (legacy_key)
  where legacy_key is not null;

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
  v_net numeric;
  v_unit numeric;
  v_cost numeric;
  v_total numeric;
  v_code text;
  v_imported int := 0;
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
    if exists (select 1 from public.orders where legacy_key = v_key) then
      v_existing := v_existing + 1;
      continue;
    end if;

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

    v_total := 0;

    for v_line in select value from jsonb_array_elements(v_bill->'lines')
    loop
      v_code := upper(btrim(coalesce(v_line->>'code', '')));
      v_qty := coalesce((nullif(v_line->>'qty', ''))::int, 0);
      v_net := coalesce((nullif(v_line->>'net', ''))::numeric, 0);
      if v_code = '' or v_qty < 1 or v_net <= 0 then
        continue;
      end if;
      v_unit := round(v_net / v_qty, 2);
      if v_unit <= 0 then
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
            v_unit,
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

      insert into public.order_items (
        order_id, variant_id, quantity, price_at_purchase, cost_at_purchase
      ) values (
        v_order, v_variant, v_qty, v_unit, v_cost
      );
      v_total := v_total + round(v_unit * v_qty, 2);
      v_lines := v_lines + 1;
    end loop;

    if v_total <= 0 then
      delete from public.orders where id = v_order;
      continue;
    end if;

    update public.orders
       set total_amount = v_total
     where id = v_order;
    v_imported := v_imported + 1;
  end loop;

  return jsonb_build_object(
    'imported', v_imported,
    'already_there', v_existing,
    'lines', v_lines,
    'items_added', v_created
  );
end;
$$;

revoke all on function public.import_legacy_bills(jsonb) from public;
grant execute on function public.import_legacy_bills(jsonb) to authenticated, service_role;
