-- 043: Bring the old software's HSN GST summary across.
-- Run once in the Supabase SQL editor. Safe to re-run.
--
-- Each import is one period (usually a month) of the HSN summary: HSN, qty,
-- total value, item discount, net value, taxable value. Importing the same
-- From/To again replaces that period. Stock and the cash drawer are not changed.
--
-- The GST report uses a saved period when the dates on screen fully cover it,
-- so those months are not also counted from bills.

create table if not exists public.legacy_gst_hsn (
  id uuid primary key default gen_random_uuid(),
  period_from date not null,
  period_to date not null,
  hsn text not null default '',
  pieces numeric not null default 0,
  total_value numeric not null default 0,
  item_disc numeric not null default 0,
  net_value numeric not null default 0,
  taxable_value numeric not null default 0,
  gst_amount numeric not null default 0,
  imported_at timestamptz not null default now(),
  constraint legacy_gst_hsn_period_ok check (period_from <= period_to),
  constraint legacy_gst_hsn_unique unique (period_from, period_to, hsn)
);

create index if not exists legacy_gst_hsn_period_idx
  on public.legacy_gst_hsn (period_from, period_to);

alter table public.legacy_gst_hsn enable row level security;

create or replace function public.import_legacy_gst(
  p_from date,
  p_to date,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_hsn text;
  v_pieces numeric;
  v_total numeric;
  v_disc numeric;
  v_net numeric;
  v_taxable numeric;
  v_gst numeric;
  v_saved int := 0;
  v_replaced boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import the old GST report.' using errcode = 'PT403';
  end if;
  if p_from is null or p_to is null then
    raise exception 'Choose the From and To dates for this GST report.' using errcode = 'PT400';
  end if;
  if p_from > p_to then
    raise exception 'The start date is after the end date.' using errcode = 'PT400';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'The GST report has no HSN rows.' using errcode = 'PT400';
  end if;

  if exists (
    select 1 from public.legacy_gst_hsn
    where period_from = p_from and period_to = p_to
  ) then
    v_replaced := true;
    delete from public.legacy_gst_hsn
    where period_from = p_from and period_to = p_to;
  elsif exists (
    select 1 from public.legacy_gst_hsn
    where period_from <= p_to and period_to >= p_from
  ) then
    raise exception 'Those dates overlap a GST report that is already imported. Use the same From and To to replace it, or pick dates that do not overlap.'
      using errcode = 'PT400';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    v_hsn := btrim(coalesce(v_row->>'hsn', ''));
    v_pieces := coalesce((nullif(v_row->>'pieces', ''))::numeric, 0);
    v_total := coalesce((nullif(v_row->>'total_value', ''))::numeric, 0);
    v_disc := coalesce((nullif(v_row->>'item_disc', ''))::numeric, 0);
    v_net := coalesce((nullif(v_row->>'net_value', ''))::numeric, 0);
    v_taxable := coalesce((nullif(v_row->>'taxable_value', ''))::numeric, 0);
    v_gst := coalesce((nullif(v_row->>'gst_amount', ''))::numeric, 0);

    if v_hsn <> '' and v_hsn !~ '^\d{4,8}$' then
      continue;
    end if;
    if v_net <= 0 and v_taxable <= 0 and v_pieces <= 0 then
      continue;
    end if;
    if v_taxable <= 0 and v_net > 0 then
      v_taxable := round(v_net / 1.05, 2);
    end if;
    if v_gst <= 0 and v_net > 0 then
      v_gst := round(v_net - v_taxable, 2);
    end if;

    insert into public.legacy_gst_hsn (
      period_from, period_to, hsn, pieces, total_value, item_disc,
      net_value, taxable_value, gst_amount
    ) values (
      p_from, p_to, v_hsn, v_pieces, round(v_total, 2), round(v_disc, 2),
      round(v_net, 2), round(v_taxable, 2), round(v_gst, 2)
    )
    on conflict (period_from, period_to, hsn) do update set
      pieces = excluded.pieces,
      total_value = excluded.total_value,
      item_disc = excluded.item_disc,
      net_value = excluded.net_value,
      taxable_value = excluded.taxable_value,
      gst_amount = excluded.gst_amount,
      imported_at = now();

    v_saved := v_saved + 1;
  end loop;

  if v_saved = 0 then
    raise exception 'The GST report has no HSN rows.' using errcode = 'PT400';
  end if;

  return jsonb_build_object(
    'saved', v_saved,
    'replaced', v_replaced,
    'from', p_from,
    'to', p_to
  );
end;
$$;

create or replace function public.legacy_gst_imports()
returns table (
  period_from date,
  period_to date,
  hsn_count bigint,
  net_value numeric,
  imported_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can view reports.' using errcode = 'PT403';
  end if;

  return query
  select
    g.period_from,
    g.period_to,
    count(*)::bigint,
    round(coalesce(sum(g.net_value), 0), 2),
    max(g.imported_at)
  from public.legacy_gst_hsn g
  group by g.period_from, g.period_to
  order by g.period_from desc, g.period_to desc;
end;
$$;

create or replace function public.legacy_gst_hsn_rows(
  p_from date default null,
  p_to date default null
)
returns table (
  period_from date,
  period_to date,
  hsn text,
  pieces numeric,
  total_value numeric,
  item_disc numeric,
  net_value numeric,
  taxable_value numeric,
  gst_amount numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can view reports.' using errcode = 'PT403';
  end if;
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'The start date is after the end date.' using errcode = 'PT400';
  end if;

  return query
  select
    g.period_from,
    g.period_to,
    g.hsn,
    g.pieces,
    g.total_value,
    g.item_disc,
    g.net_value,
    g.taxable_value,
    g.gst_amount
  from public.legacy_gst_hsn g
  where (p_from is null or g.period_to >= p_from)
    and (p_to is null or g.period_from <= p_to)
  order by g.period_from, g.hsn;
end;
$$;

revoke all on function public.import_legacy_gst(date, date, jsonb) from public, anon;
revoke all on function public.legacy_gst_imports() from public, anon;
revoke all on function public.legacy_gst_hsn_rows(date, date) from public, anon;
grant execute on function public.import_legacy_gst(date, date, jsonb) to authenticated, service_role;
grant execute on function public.legacy_gst_imports() to authenticated, service_role;
grant execute on function public.legacy_gst_hsn_rows(date, date) to authenticated, service_role;

notify pgrst, 'reload schema';
