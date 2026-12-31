import type { SupabaseClient } from "@supabase/supabase-js";
import type { CheckoutRequest, CheckoutResponse, PaymentMethod, PosPaymentMethod, OrderSource } from "@/types/order";
import {
  normalizedShipping,
  posCustomerShipping,
  validatePosCustomer,
  validateShipping,
} from "@/lib/shipping";

const ONLINE_PAYMENT_METHODS: PaymentMethod[] = ["CASH", "UPI"];
const POS_PAYMENT_METHODS: PosPaymentMethod[] = ["CASH", "UPI", "CARD", "SPLIT"];
const ORDER_SOURCES: OrderSource[] = ["ONLINE", "POS"];

/** An error with the HTTP status the API layer should answer with. */
export class CheckoutError extends Error {
  constructor(
    message: string,
    public readonly status: 400 | 403 | 404 | 409 | 500 = 400
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

/** Maps the Postgres error codes raised by supabase/migrations/013 to HTTP statuses. */
export function statusFromDbError(error: { code?: string; message: string }): CheckoutError["status"] {
  switch (error.code) {
    case "PT400":
      return 400;
    case "PT403":
      return 403;
    case "PT404":
      return 404;
    case "PT409":
      return 409;
    case "42501":
      return 403;
    default:
      return 500;
  }
}

export function toCheckoutError(error: { code?: string; message: string }) {
  const lower = error.message.toLowerCase();
  const missingFn =
    error.code === "PGRST202" ||
    (lower.includes("function") && lower.includes("could not find"));
  const hint = missingFn
    ? "\n\nRun the latest supabase/migrations (through 048) in the Supabase SQL Editor."
    : "";
  return new CheckoutError(error.message + hint, statusFromDbError(error));
}

/**
 * Places an order through the `place_order` Postgres function, which runs the
 * stock check, stock decrement and order insert in ONE transaction with row
 * locks. Prices always come from the database; only a signed-in staff user
 * posting a POS bill may send a discounted `unit_price` (never above MRP).
 *
 * - Online checkout: call with the service-role client from /api/checkout.
 * - POS: call with the signed-in staff user's browser client.
 */
export async function placeOrder(
  supabase: SupabaseClient,
  body: CheckoutRequest
): Promise<CheckoutResponse> {
  const { payment_method, source, items, shipping, sales_person_id, cash_received, cash_change, cash_amount } = body;
  const couponCode = typeof body.coupon_code === "string" ? body.coupon_code.trim().toUpperCase() : "";

  if (source === "POS") {
    if (!POS_PAYMENT_METHODS.includes(payment_method)) {
      throw new CheckoutError("payment_method must be CASH, UPI, CARD, or SPLIT");
    }
  } else if (
    !ONLINE_PAYMENT_METHODS.includes(payment_method as PaymentMethod) ||
    payment_method === "SPLIT" ||
    payment_method === "CARD"
  ) {
    throw new CheckoutError("payment_method must be CASH or UPI");
  }
  if (!ORDER_SOURCES.includes(source)) {
    throw new CheckoutError("source must be ONLINE or POS");
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new CheckoutError("Cart is empty");
  }

  const lines = items.map((item) => ({
    variant_id: String(item.variant_id ?? ""),
    quantity: Number(item.quantity),
    ...(item.unit_price == null ? {} : { unit_price: Number(item.unit_price) }),
  }));

  if (lines.some((line) => !line.variant_id || !Number.isInteger(line.quantity) || line.quantity < 1)) {
    throw new CheckoutError("Each item needs a variant_id and a quantity of 1+");
  }

  let delivery: ReturnType<typeof normalizedShipping> | null = null;
  if (source === "ONLINE") {
    if (!shipping) throw new CheckoutError("Add a delivery name, phone, and address.");
    const shippingError = validateShipping(shipping);
    if (shippingError) throw new CheckoutError(shippingError);
    delivery = normalizedShipping(shipping);
  } else if (source === "POS") {
    if (!shipping) throw new CheckoutError("Enter the customer name and phone.");
    const customerError = validatePosCustomer(shipping.customer_name, shipping.customer_phone);
    if (customerError) throw new CheckoutError(customerError);
    delivery = posCustomerShipping(shipping.customer_name, shipping.customer_phone);
  }

  const { data, error } = await supabase.rpc("place_order", {
    p_payment_method: payment_method,
    p_source: source,
    p_items: lines,
    p_shipping: delivery,
    p_sales_person_id: source === "POS" ? (sales_person_id ?? null) : null,
    // POS cash and the cash part of a split move the cash counter.
    p_cash_received:
      source === "POS" && (payment_method === "CASH" || payment_method === "SPLIT")
        ? (cash_received ?? null)
        : null,
    p_cash_change:
      source === "POS" && (payment_method === "CASH" || payment_method === "SPLIT")
        ? (cash_change ?? null)
        : null,
    ...(couponCode ? { p_coupon_code: couponCode } : {}),
    ...(source === "POS" && payment_method === "SPLIT" ? { p_cash_amount: cash_amount ?? null } : {}),
  });

  if (error) throw toCheckoutError(error);

  const result = data as {
    order_id: string;
    total_amount: number | string;
    coupon_code?: string | null;
    coupon_discount?: number | string | null;
  };
  return {
    order_id: result.order_id,
    total_amount: Number(result.total_amount),
    coupon_code: result.coupon_code ?? null,
    coupon_discount: Number(result.coupon_discount ?? 0),
  };
}
