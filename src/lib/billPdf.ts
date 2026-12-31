import { STORE_RECEIPT } from "@/lib/storeReceipt";
import type { PosReceipt } from "@/lib/posReceipt";

function money(n: number) {
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pdfText(text: string) {
  return text.replace(/₹/g, "Rs. ");
}

function fileSafe(billNo: string) {
  return billNo.replace(/[^\w.-]+/g, "-");
}

export function billPdfFileName(billNo: string) {
  return `Bill-${fileSafe(billNo)}.pdf`;
}

/** A4 tax invoice the customer can open from WhatsApp or email. */
export async function buildBillPdf(receipt: PosReceipt): Promise<Uint8Array> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  const right = pageWidth - margin;
  let y = 52;

  const center = (text: string, size: number, font: "normal" | "bold" = "normal") => {
    doc.setFont("helvetica", font);
    doc.setFontSize(size);
    doc.text(text, pageWidth / 2, y, { align: "center" });
  };

  doc.setTextColor(40);
  center(STORE_RECEIPT.name, 11, "bold");
  y += 22;
  doc.setFont("times", "bold");
  doc.setFontSize(26);
  doc.text(STORE_RECEIPT.nameLine2, pageWidth / 2, y, { align: "center" });
  y += 16;
  doc.setDrawColor(30);
  doc.setLineWidth(0.6);
  doc.line(margin + 80, y, right - 80, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(50);
  for (const line of STORE_RECEIPT.addressLines) {
    center(line, 9);
    y += 12;
  }
  center(`GSTIN ${STORE_RECEIPT.gstin}   ·   Ph ${STORE_RECEIPT.phone}`, 9);
  y += 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(20);
  doc.text("TAX INVOICE", pageWidth / 2, y, { align: "center" });
  y += 18;
  doc.line(margin, y, right, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Bill no.  ${receipt.billNo}`, margin, y);
  doc.text(`Date  ${receipt.dateLabel}`, pageWidth / 2, y, { align: "center" });
  doc.text(`Time  ${receipt.timeLabel}`, right, y, { align: "right" });
  y += 16;

  if (receipt.customerName || receipt.customerPhone) {
    doc.setFont("helvetica", "bold");
    doc.text("Customer", margin, y);
    y += 13;
    doc.setFont("helvetica", "normal");
    if (receipt.customerName) {
      doc.text(receipt.customerName.toUpperCase(), margin, y);
      y += 13;
    }
    if (receipt.customerPhone) {
      doc.text(`+91 ${receipt.customerPhone}`, margin, y);
      y += 13;
    }
  }

  if (receipt.exchangeOfBillNo) {
    doc.text(`Exchange of bill ${receipt.exchangeOfBillNo}`, margin, y);
    y += 14;
  }

  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("ITEM", margin, y);
  doc.text("QTY", right - 120, y, { align: "right" });
  doc.text("AMOUNT", right, y, { align: "right" });
  y += 6;
  doc.line(margin, y, right, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  for (const line of receipt.lines) {
    const title = doc.splitTextToSize(line.desc.toUpperCase(), right - margin - 150);
    doc.text(title, margin, y);
    doc.text(String(line.qty), right - 120, y, { align: "right" });
    doc.text(money(line.value), right, y, { align: "right" });
    y += title.length * 12;
    const detail = [line.code, line.discountPercent > 0 ? `${line.discountPercent}% off` : ""]
      .filter(Boolean)
      .join("  ·  ");
    doc.setFontSize(8);
    doc.setTextColor(80);
    doc.text(detail, margin, y);
    if (line.discountPercent > 0) {
      doc.text(money(line.rate * line.qty), right, y, { align: "right" });
    }
    doc.setTextColor(20);
    doc.setFontSize(10);
    y += 16;
    if (y > 740) {
      doc.addPage();
      y = 52;
    }
  }

  doc.line(margin, y, right, y);
  y += 16;
  doc.text(`Subtotal · ${receipt.itemCount} ${receipt.itemCount === 1 ? "piece" : "pieces"}`, margin, y);
  doc.text(money(receipt.total), right, y, { align: "right" });
  y += 14;
  doc.text(receipt.couponCode ? `Discount (coupon ${receipt.couponCode})` : "Discount", margin, y);
  doc.text(receipt.discount > 0 ? `- ${money(receipt.discount)}` : money(0), right, y, { align: "right" });
  y += 14;
  if (receipt.exchangeCredit != null && receipt.exchangeCredit > 0) {
    doc.text("Exchange credit", margin, y);
    doc.text(`- ${money(receipt.exchangeCredit)}`, right, y, { align: "right" });
    y += 14;
  }

  y += 4;
  doc.setLineWidth(1);
  doc.line(margin, y, right, y);
  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(receipt.exchangeOfBillNo ? "AMOUNT DUE" : "NET AMOUNT", margin, y);
  doc.setFontSize(14);
  doc.text(`Rs. ${money(receipt.amountDue ?? receipt.netAmount)}`, right, y, { align: "right" });
  y += 10;
  doc.line(margin, y, right, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Attended by ${receipt.attendedBy || "—"}`, margin, y);
  y += 12;
  const paid = doc.splitTextToSize(`Paid by ${pdfText(receipt.payment)}`, right - margin);
  doc.text(paid, margin, y);
  y += paid.length * 12 + 6;

  doc.setFont("helvetica", "bold");
  doc.text("TAX INCLUDED", margin, y);
  y += 13;
  doc.setFont("helvetica", "normal");
  doc.text(`CGST ${STORE_RECEIPT.cgstRate.toFixed(1)}% on ${money(receipt.taxable)}`, margin, y);
  doc.text(money(receipt.cgst), right, y, { align: "right" });
  y += 12;
  doc.text(`SGST ${STORE_RECEIPT.sgstRate.toFixed(1)}% on ${money(receipt.taxable)}`, margin, y);
  doc.text(money(receipt.sgst), right, y, { align: "right" });
  y += 20;

  const terms = receipt.terms?.length ? receipt.terms : STORE_RECEIPT.terms;
  if (terms.length) {
    doc.setFont("helvetica", "bold");
    doc.text("TERMS", margin, y);
    y += 13;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    for (const term of terms) {
      const wrapped = doc.splitTextToSize(`·  ${term}`, right - margin);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 11;
    }
  }

  y += 16;
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  doc.text("Thank you & visit again", pageWidth / 2, y, { align: "center" });

  return new Uint8Array(doc.output("arraybuffer"));
}
