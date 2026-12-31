import { STORE_RECEIPT } from "@/lib/storeReceipt";
import type { PosReceipt } from "@/lib/posReceipt";

function inr(n: number) {
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const SANS = "font-['Segoe_UI',Calibri,var(--font-geist-sans),sans-serif]";
const SERIF = "font-['Palatino_Linotype',Palatino,Georgia,'Times_New_Roman',serif]";

/** Compact caption. Tracking stays tight so thermal type does not look spaced out. */
function Caption({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`text-[8px] font-semibold leading-none tracking-[0.12em] uppercase ${className}`}>
      {children}
    </p>
  );
}

/**
 * 80mm thermal receipt (prints about 72mm wide). Clean type, no watermark over
 * the lines. Bold reserved for the amount to pay.
 */
export function TaxInvoiceReceipt({ receipt }: { receipt: PosReceipt }) {
  return (
    <div
      className={`pos-receipt relative mx-auto w-[72mm] overflow-visible bg-white px-[3.5mm] pt-[0.8mm] pb-[4mm] ${SANS} text-[11px] font-medium leading-[1.3] text-black`}
    >
      {/* ---------- Letterhead ---------- */}
      <header className="text-center">
        <p className="text-[8.5px] font-semibold tracking-[0.28em] uppercase">{STORE_RECEIPT.name}</p>
        <p className={`receipt-brand mt-0.5 ${SERIF} text-[28px] font-semibold leading-none tracking-[0.22em] uppercase`}>
          {STORE_RECEIPT.nameLine2}
        </p>
        <div className="mx-auto mt-1.5 flex items-center gap-1.5">
          <span className="h-px flex-1 bg-black" />
          <span className="size-[3px] rotate-45 bg-black" />
          <span className="h-px flex-1 bg-black" />
        </div>
        <div className="mx-auto mt-[1.5px] h-px w-[42%] bg-black" />
        <p className="mt-1.5 text-[9px] leading-[1.35] tracking-[0.04em]">
          {STORE_RECEIPT.addressLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
        <p className="mt-1 text-[9px] tracking-[0.03em]">
          GSTIN {STORE_RECEIPT.gstin}
          <span className="mx-1">·</span>
          Ph {STORE_RECEIPT.phone}
        </p>
        <p className="mt-2 inline-block border border-black px-3 py-[3px] text-[8.5px] font-semibold tracking-[0.2em] uppercase">
          Tax Invoice
        </p>
      </header>

      {/* ---------- Bill meta ---------- */}
      <div className="mt-2.5 grid grid-cols-3 border-y border-black py-1.5">
        <div>
          <Caption>Bill no.</Caption>
          <p className="mt-0.5 text-[11px]">{receipt.billNo}</p>
        </div>
        <div className="text-center">
          <Caption>Date</Caption>
          <p className="mt-0.5 text-[11px]">{receipt.dateLabel}</p>
        </div>
        <div className="text-right">
          <Caption>Time</Caption>
          <p className="mt-0.5 text-[11px]">{receipt.timeLabel}</p>
        </div>
      </div>

      {receipt.customerName || receipt.customerPhone ? (
        <div className="mt-1.5 border-b border-dotted border-black/70 pb-1.5 text-[10.5px]">
          <Caption className="mb-0.5">Customer</Caption>
          {receipt.customerName ? (
            <p className="leading-[1.25] tracking-[0.04em] uppercase">{receipt.customerName}</p>
          ) : null}
          {receipt.customerPhone ? (
            <p className="mt-0.5 tabular-nums">+91 {receipt.customerPhone}</p>
          ) : null}
        </div>
      ) : null}

      {/* ---------- Items ---------- */}
      <div className="mt-1.5">
        <div className="grid grid-cols-[1fr_auto_auto] gap-x-2 pb-1">
          <Caption>Item</Caption>
          <Caption className="w-7 text-right">Qty</Caption>
          <Caption className="w-[17mm] text-right">Amount</Caption>
        </div>

        <div className="border-t border-black">
          {receipt.lines.map((line, index) => (
            <div
              key={`${line.sl}-${line.code}`}
              className={`grid grid-cols-[1fr_auto_auto] items-start gap-x-2 py-1 ${
                index > 0 ? "border-t border-dotted border-black/70" : ""
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11.5px] leading-[1.25] tracking-[0.03em] uppercase">{line.desc}</p>
                <p className="mt-0.5 text-[9px]">
                  {line.code}
                  {line.discountPercent > 0 ? ` · ${line.discountPercent}% off` : ""}
                </p>
              </div>
              <p className="w-7 text-right tabular-nums">{line.qty}</p>
              <div className="w-[17mm] text-right">
                <p className="tabular-nums">{inr(line.value)}</p>
                {line.discountPercent > 0 ? (
                  <p className="mt-0.5 text-[9px] tabular-nums line-through">{inr(line.rate * line.qty)}</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ---------- Totals ---------- */}
      {receipt.exchangeOfBillNo ? (
        <p className="mt-1.5 text-center text-[9.5px] tracking-[0.04em] uppercase">
          Exchange of bill {receipt.exchangeOfBillNo}
        </p>
      ) : null}

      <div className="border-t border-black pt-1.5">
        <p className="flex justify-between py-px">
          <span>
            Subtotal · {receipt.itemCount} {receipt.itemCount === 1 ? "piece" : "pieces"}
          </span>
          <span className="tabular-nums">{inr(receipt.total)}</span>
        </p>
        <p className="flex justify-between py-px">
          <span>{receipt.couponCode ? `Discount (coupon ${receipt.couponCode})` : "Discount"}</span>
          <span className="tabular-nums">{receipt.discount > 0 ? `− ${inr(receipt.discount)}` : inr(0)}</span>
        </p>
        {receipt.exchangeCredit != null && receipt.exchangeCredit > 0 ? (
          <p className="flex justify-between py-px">
            <span>Exchange credit</span>
            <span className="tabular-nums">− {inr(receipt.exchangeCredit)}</span>
          </p>
        ) : null}
      </div>

      <div className="mt-1.5 border-y border-black py-0.5">
        <div className="flex items-baseline justify-between border-y border-black px-0 py-1.5">
          <span className="text-[10px] font-semibold tracking-[0.12em] uppercase">
            {receipt.exchangeOfBillNo ? "Amount due" : "Net amount"}
          </span>
          <span className="text-[18px] leading-none font-bold tabular-nums">
            <span className="mr-1 text-[10px] font-semibold">Rs.</span>
            {inr(receipt.amountDue ?? receipt.netAmount)}
          </span>
        </div>
      </div>

      <p className="mt-1.5 flex justify-between text-[10px]">
        <span>Attended by {receipt.attendedBy || "—"}</span>
        <span>Paid by {receipt.payment}</span>
      </p>

      {/* ---------- Tax ---------- */}
      <div className="mt-1.5 text-[9.5px] leading-[1.35]">
        <Caption className="mb-0.5">Tax included</Caption>
        <p className="flex justify-between">
          <span>
            CGST {STORE_RECEIPT.cgstRate.toFixed(1)}% on {inr(receipt.taxable)}
          </span>
          <span className="tabular-nums">{inr(receipt.cgst)}</span>
        </p>
        <p className="flex justify-between">
          <span>
            SGST {STORE_RECEIPT.sgstRate.toFixed(1)}% on {inr(receipt.taxable)}
          </span>
          <span className="tabular-nums">{inr(receipt.sgst)}</span>
        </p>
      </div>

      {/* ---------- Terms & thanks ---------- */}
      {(receipt.terms ?? STORE_RECEIPT.terms).length > 0 ? (
        <div className="mt-2 border-t border-dotted border-black pt-1.5">
          <Caption className="mb-0.5">Terms</Caption>
          <ul className="text-[9px] leading-[1.35]">
            {(receipt.terms ?? STORE_RECEIPT.terms).map((term) => (
              <li key={term} className="flex gap-1.5">
                <span aria-hidden>·</span>
                <span>{term}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <footer className="mt-3 text-center">
        <div className="mx-auto mb-1.5 flex items-center justify-center gap-1.5">
          <span className="h-px w-8 bg-black" />
          <span className="size-0.75 rotate-45 bg-black" />
          <span className="h-px w-8 bg-black" />
        </div>
        <p className={`receipt-thanks ${SERIF} text-[13px] leading-none`}>
          {STORE_RECEIPT.footer.charAt(0) + STORE_RECEIPT.footer.slice(1).toLowerCase()}
        </p>
      </footer>
    </div>
  );
}
