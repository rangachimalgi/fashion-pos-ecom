import { cashDueFor } from "@/lib/cashLedger";
import { formatInr, formatMoney, paymentLabel } from "@/lib/formatOrder";
import type { AdminOrder, PosPaymentMethod } from "@/types/order";

export function isPosPaymentMethod(value: string): value is PosPaymentMethod {
  return value === "CASH" || value === "UPI" || value === "SPLIT" || value === "CARD";
}

export function posPaymentFromOrder(method: string | null | undefined): PosPaymentMethod {
  if (method === "UPI" || method === "SPLIT" || method === "CARD") return method;
  return "CASH";
}

/** Cash the drawer should collect: full cash bill, or the cash part of a split. */
export function cashPortionDue(
  mode: PosPaymentMethod,
  payable: number,
  splitCash: number
): number {
  if (mode === "CASH") return cashDueFor(payable);
  if (mode === "SPLIT") return Math.max(0, Math.round(splitCash) || 0);
  return 0;
}

export function splitUpiRemainder(payable: number, cash: number): number {
  return Math.round((Number(payable) - Number(cash)) * 100) / 100;
}

export function parseSplitCash(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return null;
  return value;
}

export function splitCashProblem(payable: number, cash: number | null): string | null {
  if (payable <= 0) return null;
  if (cash == null) return "Enter how much was paid in cash. The rest is UPI.";
  if (cash !== Math.round(cash)) return "Cash on a split bill must be whole rupees.";
  if (cash <= 0 || cash >= payable) {
    return "Split needs some cash and some UPI. Use Cash or UPI if the whole bill is one method.";
  }
  if (splitUpiRemainder(payable, cash) <= 0) {
    return "Split needs some cash and some UPI. Use Cash or UPI if the whole bill is one method.";
  }
  return null;
}

export function formatPosPayment(
  method: string,
  cashAmount?: number | null,
  upiAmount?: number | null,
  source?: AdminOrder["source"]
): string {
  if (method === "SPLIT") {
    const cash = Number(cashAmount ?? 0);
    const upi = Number(upiAmount ?? 0);
    if (cash > 0 || upi > 0) {
      return `Cash ${formatInr(cash)} + UPI ${formatMoney(upi)}`;
    }
    return "Cash + UPI";
  }
  return paymentLabel(method, source);
}

export function collectsCash(mode: PosPaymentMethod, cashDue: number): boolean {
  return (mode === "CASH" || mode === "SPLIT") && cashDue > 0;
}
