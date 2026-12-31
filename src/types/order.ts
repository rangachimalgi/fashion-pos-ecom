export type PaymentMethod = 'CASH' | 'UPI';
/** POS bills may also be paid by card, or partly in cash and partly by UPI. */
export type PosPaymentMethod = PaymentMethod | 'SPLIT' | 'CARD';
export type OrderSource = 'ONLINE' | 'POS';

export interface CheckoutItemInput {
  variant_id: string;
  quantity: number;
  /** POS line price after discount; online omits this and uses MRP. */
  unit_price?: number;
}

export interface ShippingDetails {
  customer_name: string;
  customer_phone: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  pincode: string;
}

export interface CheckoutRequest {
  payment_method: PosPaymentMethod;
  source: OrderSource;
  items: CheckoutItemInput[];
  shipping?: ShippingDetails;
  /** POS only: who attended the customer (ignored for online orders). */
  sales_person_id?: string | null;
  /** POS cash / split bills: notes/coins received from the customer, e.g. { "500": 2 }. */
  cash_received?: Record<string, number> | null;
  /** POS cash / split bills: notes/coins given back as change. */
  cash_change?: Record<string, number> | null;
  /** POS split bills: rupees paid in cash. The rest of the bill is UPI. */
  cash_amount?: number | null;
  /** Optional coupon; checked and applied by the database. POS coupon bills are priced from MRP. */
  coupon_code?: string | null;
}

export interface CheckoutResponse {
  order_id: string;
  total_amount: number;
  coupon_code?: string | null;
  coupon_discount?: number;
}

export interface OrderLineItem {
  variant_id: string;
  quantity: number;
  price_at_purchase: number;
  product_name: string | null;
  brand: string | null;
  size: string | null;
  color: string | null;
  barcode: string | null;
  base_price?: number | null;
  style_code?: string | null;
}

export interface AdminOrder {
  id: string;
  total_amount: number;
  payment_method: PosPaymentMethod | string;
  source: OrderSource | string;
  /** Cash collected on this bill (full cash bill, or the cash part of a split). */
  cash_amount: number;
  /** UPI collected on this bill (full UPI bill, or the UPI part of a split). */
  upi_amount: number;
  created_at: string | null;
  item_count: number;
  items: OrderLineItem[];
  shipping: ShippingDetails | null;
  /** POS bills: the salesperson who attended, as named when the bill was made. */
  sales_person_id: string | null;
  attended_by: string | null;
  /** When set, this POS bill was made as an exchange of that earlier bill. */
  exchange_of: string | null;
  /** Coupon used on this order (line prices already include its discount). */
  coupon_code: string | null;
  coupon_discount: number;
}
