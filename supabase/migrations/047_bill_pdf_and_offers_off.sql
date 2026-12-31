-- 047: Birthday, anniversary, and offer coupons stop.
-- The bill next-visit gift (10% on the Bill template) stays.
-- The bill PDF itself is served by the app and does not need a storage bucket.
-- Run after 038. Safe to re-run.

update public.message_templates
set coupon_enabled = false,
    updated_at = now()
where kind in ('BIRTHDAY', 'ANNIVERSARY', 'OFFER');

update public.coupons
set active = false,
    updated_at = now()
where issued_for in ('BIRTHDAY', 'ANNIVERSARY', 'OFFER')
  and active = true;

create or replace function public._bill_occasion_coupons(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Occasion gifts are off. The argument stays so existing callers keep working.
  if p_phone is null then
    return '[]'::jsonb;
  end if;
  return '[]'::jsonb;
end;
$$;

revoke all on function public._bill_occasion_coupons(text) from public, anon, authenticated;
grant execute on function public._bill_occasion_coupons(text) to service_role;

create or replace function public._issue_customer_coupon(
  p_kind text,
  p_phone text,
  p_order_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_key text;
  v_code text;
  t public.message_templates%rowtype;
  c public.coupons%rowtype;
begin
  if p_kind is null or p_kind not in ('BILL', 'BIRTHDAY', 'ANNIVERSARY', 'OFFER') then
    raise exception 'Unknown message type' using errcode = 'PT400';
  end if;
  -- Only the bill next-visit gift is issued now.
  if p_kind <> 'BILL' then
    return null;
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit Indian mobile number.' using errcode = 'PT400';
  end if;

  select * into t from public.message_templates where kind = 'BILL';
  if not found or not t.coupon_enabled then
    return null;
  end if;
  if p_order_id is null then
    raise exception 'Bill messages need the order.' using errcode = 'PT400';
  end if;

  v_key := 'BILL:' || p_order_id::text;
  select * into c from public.coupons where issue_key = v_key;
  if not found then
    loop
      v_code := 'NEXT-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
      exit when not exists (select 1 from public.coupons where code = v_code);
    end loop;

    insert into public.coupons (
      code, description, kind, value, max_discount, min_order,
      starts_on, ends_on, usage_limit, per_customer_limit, channel, active,
      restricted_phone, issue_key, issued_for
    )
    values (
      v_code, 'Next-visit gift', t.coupon_kind, t.coupon_value,
      case when t.coupon_kind = 'PERCENT' then t.coupon_max_discount end,
      t.coupon_min_order,
      v_today + 1,
      v_today + t.coupon_valid_days,
      1, 1, 'ALL', true,
      v_phone, v_key, 'BILL'
    )
    returning * into c;
  end if;

  return jsonb_build_object(
    'code', c.code,
    'description', c.description,
    'kind', c.kind,
    'value', c.value,
    'max_discount', c.max_discount,
    'min_order', c.min_order,
    'starts_on', c.starts_on,
    'ends_on', c.ends_on
  );
end;
$$;

revoke all on function public._issue_customer_coupon(text, text, uuid) from public, anon, authenticated;
grant execute on function public._issue_customer_coupon(text, text, uuid) to service_role;
