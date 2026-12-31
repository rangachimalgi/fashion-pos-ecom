"use client";

import { useCallback, useEffect, useState } from "react";
import { TaxInvoiceReceipt } from "@/components/pos/TaxInvoiceReceipt";
import type { PosReceipt } from "@/lib/posReceipt";
import { getReceiptTerms, DEFAULT_RECEIPT_TERMS } from "@/lib/receiptSettings";
import { supabase } from "@/lib/supabaseClient";
import { billFromReceipt, getCustomer, openWhatsAppMessage, sendEmailMessage } from "@/lib/messaging";

function SendBill({ receipt }: { receipt: PosReceipt }) {
  const [email, setEmail] = useState(receipt.customerEmail ?? "");
  const [busy, setBusy] = useState<"wa" | "email" | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const phone = receipt.customerPhone ?? "";
  const bill = billFromReceipt(receipt);

  useEffect(() => {
    if (receipt.customerEmail || !phone) return;
    let cancelled = false;
    getCustomer(supabase, phone)
      .then((profile) => {
        if (!cancelled && profile?.email) setEmail(profile.email);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [phone, receipt.customerEmail]);

  if (!bill || !phone) return null;

  const sendWhatsApp = async () => {
    setBusy("wa");
    setNote(null);
    try {
      const coupon = await openWhatsAppMessage(supabase, {
        kind: "BILL",
        phone,
        name: receipt.customerName ?? "",
        bill,
      });
      setNote({
        ok: true,
        text: `WhatsApp opened with the bill PDF link${coupon ? ` · coupon ${coupon.code}` : ""}. Press Send there.`,
      });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : "Could not open WhatsApp" });
    } finally {
      setBusy(null);
    }
  };

  const sendEmail = async () => {
    setBusy("email");
    setNote(null);
    try {
      const result = await sendEmailMessage(supabase, {
        kind: "BILL",
        phone,
        email,
        orderId: bill.orderId,
      });
      setNote({
        ok: true,
        text: `Emailed the bill PDF to ${result.to}${result.coupon ? ` · coupon ${result.coupon}` : ""}`,
      });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : "Email failed" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="no-print mb-3 space-y-1.5 print:hidden">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={sendWhatsApp}
          disabled={busy !== null}
          className="flex-1 rounded-full bg-[#25D366] py-2 text-sm font-semibold text-neutral-950 disabled:opacity-60"
        >
          {busy === "wa" ? "Opening…" : "WhatsApp"}
        </button>
        <button
          type="button"
          onClick={sendEmail}
          disabled={busy !== null || !email}
          title={email ? `Send to ${email}` : "No email saved for this customer"}
          className="flex-1 rounded-full bg-white/90 py-2 text-sm font-semibold text-neutral-900 disabled:opacity-50"
        >
          {busy === "email" ? "Sending…" : "Email"}
        </button>
      </div>
      {note ? (
        <p className={`text-center font-sans text-[11px] ${note.ok ? "text-emerald-200" : "text-rose-200"}`}>
          {note.text}
        </p>
      ) : null}
    </div>
  );
}

export function PosReceiptPreview({
  receipt,
  posted,
  onClose,
}: {
  receipt: PosReceipt;
  posted: boolean;
  onClose: () => void;
}) {
  const [terms, setTerms] = useState<string[]>(
    receipt.terms?.length ? receipt.terms : DEFAULT_RECEIPT_TERMS
  );

  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-receipt-print", "true");
    style.textContent = "@media print { @page { size: 80mm auto; margin: 0; } }";
    document.head.appendChild(style);

    const done = () => {
      document.documentElement.classList.remove("print-receipt");
    };
    window.addEventListener("afterprint", done);
    return () => {
      style.remove();
      window.removeEventListener("afterprint", done);
      done();
    };
  }, []);

  const printReceiptDocument = useCallback((receipt: HTMLElement) => {
    document.querySelectorAll("iframe[data-receipt-print-frame]").forEach((node) => node.remove());
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("data-receipt-print-frame", "true");
    frame.style.cssText =
      "position:fixed;right:0;bottom:0;width:80mm;height:120mm;border:0;opacity:0;pointer-events:none;";
    document.body.appendChild(frame);

    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) {
      frame.remove();
      window.print();
      return;
    }

    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((node) => node.outerHTML)
      .join("");
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8">${styles}<style>
      @page { size: 80mm auto; margin: 0; }
      html, body { margin: 0; padding: 0; background: #fff; }
      .pos-receipt { margin: 0 auto !important; }
    </style></head><body>${receipt.outerHTML}</body></html>`);
    doc.close();

    const cleanup = () => {
      frame.remove();
    };
    win.addEventListener("afterprint", cleanup, { once: true });

    const start = () => {
      win.focus();
      win.print();
    };

    const waitForStyles = Promise.all(
      Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).map(
        (link) =>
          new Promise<void>((resolve) => {
            const sheet = link as HTMLLinkElement;
            if (sheet.sheet) {
              resolve();
              return;
            }
            sheet.addEventListener("load", () => resolve(), { once: true });
            sheet.addEventListener("error", () => resolve(), { once: true });
          })
      )
    );
    const fonts = doc.fonts?.ready ?? Promise.resolve();
    void Promise.all([waitForStyles, fonts]).then(() => {
      requestAnimationFrame(start);
    });
  }, []);

  useEffect(() => {
    if (receipt.terms && receipt.terms.length > 0) {
      setTerms(receipt.terms);
      return;
    }
    let cancelled = false;
    getReceiptTerms(supabase)
      .then((next) => {
        if (!cancelled) setTerms(next);
      })
      .catch(() => {
        if (!cancelled) setTerms(DEFAULT_RECEIPT_TERMS);
      });
    return () => {
      cancelled = true;
    };
  }, [receipt.terms]);

  const printReceipt = useCallback(() => {
    const receipt = document.querySelector(".pos-receipt");
    if (!(receipt instanceof HTMLElement)) return;
    // Print only the bill. The till page and the Netlify badge stay out of the
    // job, and the roll starts at the letterhead instead of a fixed page length.
    printReceiptDocument(receipt);
  }, [printReceiptDocument]);

  // Enter / P prints the invoice. Ctrl+P (Cmd+P on a Mac) does the same, so
  // the browser print uses the 80 mm receipt layout. Esc closes the preview.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing =
        Boolean(target) &&
        (target?.tagName === "INPUT" ||
          target?.tagName === "TEXTAREA" ||
          Boolean(target?.isContentEditable));

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p" && !event.altKey) {
        event.preventDefault();
        printReceipt();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Enter" || event.key === "p" || event.key === "P") {
        event.preventDefault();
        printReceipt();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, printReceipt]);

  return (
    <div className="receipt-print-shell fixed inset-0 z-50 overflow-y-auto bg-neutral-950/80 p-6 backdrop-blur-sm print:static print:inset-auto print:h-auto print:min-h-0 print:overflow-visible print:bg-white print:p-0 print:backdrop-blur-none">
      <div className="mx-auto flex w-[72mm] flex-col items-stretch print:h-auto print:w-[72mm] print:min-h-0">
        <div className="no-print mb-3 flex gap-2 print:hidden">
          <button
            type="button"
            onClick={printReceipt}
            className="flex-1 rounded-full bg-[#d4a574] py-2 text-sm font-semibold text-neutral-950"
            title="Print (Enter)"
          >
            Print · Enter
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full bg-white/90 py-2 text-sm font-semibold text-neutral-900"
            title="Close (Esc)"
          >
            {posted ? "Done · Esc" : "Close · Esc"}
          </button>
        </div>
        <p className="no-print mb-2 text-center font-sans text-[11px] text-white/60 print:hidden">
          Enter or Ctrl+P to print
        </p>
        {posted ? <SendBill receipt={{ ...receipt, terms }} /> : null}
        {posted ? null : (
          <p className="no-print mb-2 text-center font-sans text-[11px] text-amber-200/90 print:hidden">
            Preview only — this bill is not posted yet
          </p>
        )}
        <div className="pos-print-root overflow-hidden rounded-2xl shadow-2xl print:overflow-visible print:rounded-none print:shadow-none">
          <TaxInvoiceReceipt receipt={{ ...receipt, terms }} />
        </div>
      </div>
    </div>
  );
}
