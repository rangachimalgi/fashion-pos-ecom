-- 046: Bring the old software's purchase report across.
-- Run once in the Supabase SQL editor. Safe to re-run.
--
-- Each import is one period of the purchase report: Date, Doc no, Supplier,
-- Item, Qty, Mtrs, ITEMVAL. Importing the same From/To again replaces that
-- period. Stock is not changed: the catalog / stock list already brought the
-- pieces in. The purchases report shows these rows for those dates.

create table if not exists public.legacy_purchase_lines (
  id uuid primary key default gen_random_uuid(),
  period_from date not null,
  period_to date not null,
  line_no integer not null,
  purchased_on date not null,
  doc_no text not null,
  supplier text not null default '',
  item_name text not null default '',
  invoice_no text not null default '',
  qty numeric not null default 0,
  mtrs numeric not null default 0,
  item_value numeric not null default 0,
  imported_at timestamptz not null default now(),
  constraint legacy_purchase_lines_period_ok check (period_from <= period_to),
  constraint legacy_purchase_lines_unique unique (period_from, period_to, line_no)
);

create index if not exists legacy_purchase_lines_period_idx
  on public.legacy_purchase_lines (period_from, period_to);

create index if not exists legacy_purchase_lines_date_idx
  on public.legacy_purchase_lines (purchased_on);

alter table public.legacy_purchase_lines enable row level security;

create or replace function public.import_legacy_purchases(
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
  v_on date;
  v_doc text;
  v_supplier text;
  v_item text;
  v_invoice text;
  v_qty numeric;
  v_mtrs numeric;
  v_value numeric;
  v_saved int := 0;
  v_replaced boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import the old purchase report.' using errcode = 'PT403';
  end if;
  if p_from is null or p_to is null then
    raise exception 'Choose the From and To dates for this purchase report.' using errcode = 'PT400';
  end if;
  if p_from > p_to then
    raise exception 'The start date is after the end date.' using errcode = 'PT400';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'The purchase report has no rows.' using errcode = 'PT400';
  end if;

  if exists (
    select 1 from public.legacy_purchase_lines
    where period_from = p_from and period_to = p_to
  ) then
    v_replaced := true;
    delete from public.legacy_purchase_lines
    where period_from = p_from and period_to = p_to;
  elsif exists (
    select 1 from public.legacy_purchase_lines
    where period_from <= p_to and period_to >= p_from
  ) then
    raise exception 'Those dates overlap a purchase report that is already imported. Use the same From and To to replace it, or pick dates that do not overlap.'
      using errcode = 'PT400';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    v_on := nullif(v_row->>'on', '')::date;
    v_doc := btrim(coalesce(v_row->>'doc', ''));
    v_supplier := btrim(coalesce(v_row->>'supplier', ''));
    v_item := btrim(coalesce(v_row->>'item', ''));
    v_invoice := btrim(coalesce(v_row->>'invoice_no', ''));
    v_qty := coalesce((nullif(v_row->>'qty', ''))::numeric, 0);
    v_mtrs := coalesce((nullif(v_row->>'mtrs', ''))::numeric, 0);
    v_value := coalesce((nullif(v_row->>'item_value', ''))::numeric, 0);

    if v_on is null or v_doc = '' or v_item = '' then
      continue;
    end if;
    if v_on < p_from or v_on > p_to then
      continue;
    end if;
    if v_qty = 0 and v_value = 0 then
      continue;
    end if;

    v_saved := v_saved + 1;
    insert into public.legacy_purchase_lines (
      period_from, period_to, line_no, purchased_on, doc_no, supplier,
      item_name, invoice_no, qty, mtrs, item_value
    ) values (
      p_from, p_to, v_saved, v_on, v_doc, v_supplier,
      v_item, v_invoice, v_qty, round(v_mtrs, 3), round(v_value, 2)
    );
  end loop;

  if v_saved = 0 then
    raise exception 'The purchase report has no rows in those dates.' using errcode = 'PT400';
  end if;

  return jsonb_build_object(
    'saved', v_saved,
    'replaced', v_replaced,
    'from', p_from,
    'to', p_to
  );
end;
$$;

create or replace function public.legacy_purchase_imports()
returns table (
  period_from date,
  period_to date,
  line_count bigint,
  qty numeric,
  mtrs numeric,
  item_value numeric,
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
    p.period_from,
    p.period_to,
    count(*)::bigint,
    round(coalesce(sum(p.qty), 0), 3),
    round(coalesce(sum(p.mtrs), 0), 3),
    round(coalesce(sum(p.item_value), 0), 2),
    max(p.imported_at)
  from public.legacy_purchase_lines p
  group by p.period_from, p.period_to
  order by p.period_from desc, p.period_to desc;
end;
$$;

create or replace function public.legacy_purchase_rows(
  p_from date default null,
  p_to date default null
)
returns table (
  period_from date,
  period_to date,
  line_no integer,
  purchased_on date,
  doc_no text,
  supplier text,
  item_name text,
  invoice_no text,
  qty numeric,
  mtrs numeric,
  item_value numeric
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
    p.period_from,
    p.period_to,
    p.line_no,
    p.purchased_on,
    p.doc_no,
    p.supplier,
    p.item_name,
    p.invoice_no,
    p.qty,
    p.mtrs,
    p.item_value
  from public.legacy_purchase_lines p
  where (p_from is null or p.purchased_on >= p_from)
    and (p_to is null or p.purchased_on <= p_to)
  order by p.purchased_on, p.doc_no, p.line_no;
end;
$$;

revoke all on function public.import_legacy_purchases(date, date, jsonb) from public, anon;
revoke all on function public.legacy_purchase_imports() from public, anon;
revoke all on function public.legacy_purchase_rows(date, date) from public, anon;
grant execute on function public.import_legacy_purchases(date, date, jsonb) to authenticated, service_role;
grant execute on function public.legacy_purchase_imports() to authenticated, service_role;
grant execute on function public.legacy_purchase_rows(date, date) to authenticated, service_role;

notify pgrst, 'reload schema';
