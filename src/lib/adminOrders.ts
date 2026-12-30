import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminOrder, OrderLineItem, OrderSource, ShippingDetails } from "@/types/order";

type VariantProduct = {
  name?: string | null;
  brand?: string | null;
  base_price?: number | null;
  style_code?: string | null;
};

type VariantJoin = {
  size?: string | null;
  color?: string | null;
  barcode?: string | null;
  products?: VariantProduct | VariantProduct[] | null;
};

type LineRow = {
  variant_id?: string;
  quantity?: number;
  price_at_purchase?: number;
  product_variants?: VariantJoin | VariantJoin[] | null;
};

type OrderRow = {
  id: string;
  total_amount?: number;
  payment_method?: string;
  source?: string;
  created_at?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  address_line1?: string | null;
  address_line2?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  sales_person_id?: string | null;
  attended_by_name?: string | null;
  exchange_of?: string | null;
  coupon_code?: string | null;
  coupon_discount?: number | string | null;
  cash_amount?: number | string | null;
  upi_amount?: number | string | null;
  order_items?: LineRow[] | null;
};

function asProduct(value: VariantJoin["products"]): VariantProduct | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function asVariant(value: LineRow["product_variants"]): VariantJoin | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function normalizeLine(row: LineRow): OrderLineItem | null {
  const variantId = row.variant_id ? String(row.variant_id) : "";
  const quantity = Number(row.quantity);
  if (!variantId || !Number.isFinite(quantity)) return null;

  const variant = asVariant(row.product_variants);
  const product = asProduct(variant?.products);

  return {
    variant_id: variantId,
    quantity,
    price_at_purchase: Number(row.price_at_purchase ?? 0),
    product_name: product?.name ?? null,
    brand: product?.brand ?? null,
    size: variant?.size ?? null,
    color: variant?.color ?? null,
    barcode: variant?.barcode ?? null,
    base_price: product?.base_price != null ? Number(product.base_price) : null,
    style_code: product?.style_code ?? null,
  };
}

// order_items.variant_id has no foreign key, so PostgREST cannot embed
// product_variants here. Load the lines, then fill product details by id.
const ORDER_ITEMS_SELECT = "order_items(variant_id, quantity, price_at_purchase)";

const IN_CHUNK = 150;
/** PostgREST returns at most this many rows unless the query pages with range(). */
const PAGE = 1000;

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function lineNeedsProduct(line: OrderLineItem) {
  return !line.product_name || !line.barcode || line.base_price == null;
}

async function enrichBareLines(
  supabase: SupabaseClient,
  lines: OrderLineItem[]
): Promise<OrderLineItem[]> {
  const needy = lines.filter(lineNeedsProduct);
  if (!needy.length) return lines;

  const variantIds = [...new Set(needy.map((line) => line.variant_id))];
  const rows: Array<{
    id: string;
    size?: string | null;
    color?: string | null;
    barcode?: string | null;
    products?: VariantProduct | VariantProduct[] | null;
  }> = [];

  for (const chunk of chunks(variantIds, IN_CHUNK)) {
    const { data } = await supabase
      .from("product_variants")
      .select("id, size, color, barcode, products(name, brand, base_price, style_code)")
      .in("id", chunk);
    rows.push(...((data ?? []) as typeof rows));
  }

  const map = new Map(rows.map((row) => [row.id, row]));

  return lines.map((line) => {
    const variant = map.get(line.variant_id);
    if (!variant) return line;
    const product = asProduct(variant.products);
    return {
      ...line,
      product_name: line.product_name ?? product?.name ?? null,
      brand: line.brand ?? product?.brand ?? null,
      size: line.size ?? variant.size ?? null,
      color: line.color ?? variant.color ?? null,
      barcode: line.barcode ?? variant.barcode ?? null,
      base_price:
        line.base_price ??
        (product?.base_price != null ? Number(product.base_price) : null),
      style_code: line.style_code ?? product?.style_code ?? null,
    };
  });
}

async function loadItemsForOrders(
  supabase: SupabaseClient,
  orders: OrderRow[]
): Promise<Map<string, OrderLineItem[]>> {
  const itemsByOrder = new Map<string, OrderLineItem[]>();

  for (const order of orders) {
    if (Array.isArray(order.order_items) && order.order_items.length > 0) {
      const lines = order.order_items
        .map(normalizeLine)
        .filter((item): item is OrderLineItem => !!item);
      if (lines.length > 0) itemsByOrder.set(order.id, lines);
    }
  }

  const missingIds = orders.map((order) => order.id).filter((id) => !itemsByOrder.has(id));

  for (const chunk of chunks(missingIds, IN_CHUNK)) {
    for (let start = 0; start < 20_000; start += PAGE) {
      const { data, error } = await supabase
        .from("order_items")
        .select("order_id, variant_id, quantity, price_at_purchase")
        .in("order_id", chunk)
        .range(start, start + PAGE - 1);

      if (error || !data) break;
      for (const row of data as Array<LineRow & { order_id?: string }>) {
        const orderId = row.order_id ? String(row.order_id) : "";
        const line = normalizeLine(row);
        if (!orderId || !line) continue;
        const current = itemsByOrder.get(orderId) ?? [];
        current.push(line);
        itemsByOrder.set(orderId, current);
      }
      if (data.length < PAGE) break;
    }
  }

  const allLines = [...itemsByOrder.values()].flat();
  const enriched = await enrichBareLines(supabase, allLines);
  const byKey = new Map<string, OrderLineItem[]>();
  let offset = 0;
  for (const [orderId, lines] of itemsByOrder) {
    byKey.set(orderId, enriched.slice(offset, offset + lines.length));
    offset += lines.length;
  }

  return byKey;
}

function shippingFromRow(order: OrderRow): ShippingDetails | null {
  if (!order.customer_name && !order.customer_phone && !order.address_line1) {
    return null;
  }

  return {
    customer_name: order.customer_name ?? "",
    customer_phone: order.customer_phone ?? "",
    address_line1: order.address_line1 ?? "",
    address_line2: order.address_line2 ?? "",
    city: order.city ?? "",
    state: order.state ?? "",
    pincode: order.pincode ?? "",
  };
}

function toAdminOrder(order: OrderRow, items: OrderLineItem[]): AdminOrder {
  const itemsTotal = items.reduce(
    (sum, line) => sum + Number(line.price_at_purchase) * Number(line.quantity),
    0
  );

  return {
    id: order.id,
    total_amount: items.length
      ? Math.round(itemsTotal * 100) / 100
      : Number(order.total_amount ?? 0),
    payment_method: order.payment_method || "—",
    source: order.source || "—",
    cash_amount: Number(order.cash_amount ?? 0),
    upi_amount: Number(order.upi_amount ?? 0),
    created_at: order.created_at ?? null,
    item_count: items.reduce((sum, line) => sum + Number(line.quantity), 0),
    items,
    shipping: shippingFromRow(order),
    sales_person_id: order.sales_person_id ?? null,
    attended_by: order.attended_by_name ?? null,
    exchange_of: order.exchange_of ?? null,
    coupon_code: order.coupon_code ?? null,
    coupon_discount: Number(order.coupon_discount ?? 0),
  };
}

async function fetchOrderPages(
  supabase: SupabaseClient,
  select: string,
  options?: { source?: OrderSource; from?: string; to?: string }
): Promise<{ rows: OrderRow[]; error: { message: string; code?: string } | null }> {
  const rows: OrderRow[] = [];
  for (let start = 0; start < 50_000; start += PAGE) {
    let query = supabase.from("orders").select(select);
    if (options?.source) query = query.eq("source", options.source);
    if (options?.from) query = query.gte("created_at", options.from);
    if (options?.to) query = query.lt("created_at", options.to);
    const { data, error } = await query
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + PAGE - 1);
    if (error) return { rows, error };
    const page = (data ?? []) as unknown as OrderRow[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return { rows, error: null };
}

export async function listAdminOrders(
  supabase: SupabaseClient,
  options?: { source?: OrderSource; from?: string; to?: string }
): Promise<AdminOrder[]> {
  const nestedSelect = `*, ${ORDER_ITEMS_SELECT}`;
  let { rows, error } = await fetchOrderPages(supabase, nestedSelect, options);

  if (error) {
    const retry = await fetchOrderPages(supabase, "*", options);
    rows = retry.rows;
    error = retry.error;
  }

  if (error) {
    const extra =
      error.message.toLowerCase().includes("policy") || error.code === "42501"
        ? "\n\nRun supabase/migrations/005_admin_order_reads.sql in the Supabase SQL Editor."
        : error.message.toLowerCase().includes("does not exist")
          ? "\n\nNo orders table yet. Close a POS invoice or bag checkout once to create it."
          : "";
    throw new Error(error.message + extra);
  }

  const itemsByOrder = await loadItemsForOrders(supabase, rows);

  return rows.map((order) => toAdminOrder(order, itemsByOrder.get(order.id) ?? []));
}

export async function getAdminOrder(
  supabase: SupabaseClient,
  id: string
): Promise<AdminOrder | null> {
  let { data, error } = await supabase
    .from("orders")
    .select(`*, ${ORDER_ITEMS_SELECT}`)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    const retry = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    const extra =
      error.message.toLowerCase().includes("policy") || error.code === "42501"
        ? "\n\nRun supabase/migrations/005_admin_order_reads.sql in the Supabase SQL Editor."
        : "";
    throw new Error(error.message + extra);
  }
  if (!data) return null;

  const order = data as OrderRow;
  const itemsByOrder = await loadItemsForOrders(supabase, [order]);
  return toAdminOrder(order, itemsByOrder.get(order.id) ?? []);
}
