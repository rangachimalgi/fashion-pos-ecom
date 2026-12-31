import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { AuthError, requireStaff } from "@/lib/serverAuth";
import { getAdminOrder } from "@/lib/adminOrders";
import { buildPosReceiptFromOrder } from "@/lib/posReceipt";
import { DEFAULT_RECEIPT_TERMS, normalizeReceiptTerms } from "@/lib/receiptSettings";
import { billPdfFileName, buildBillPdf } from "@/lib/billPdf";
import { billPdfSignature, billPdfSignatureOk, publicRequestOrigin } from "@/lib/billPdfSign";
import type { PosReceipt } from "@/lib/posReceipt";
import type { SupabaseClient } from "@supabase/supabase-js";

async function receiptForOrder(admin: SupabaseClient, orderId: string): Promise<PosReceipt | null> {
  const order = await getAdminOrder(admin, orderId);
  if (!order) return null;

  const receipt = buildPosReceiptFromOrder(order, order.attended_by ?? "");
  if (order.created_at) {
    const at = new Date(order.created_at);
    receipt.dateLabel = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    }).format(at);
    receipt.timeLabel = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(at);
  }
  const termsRow = await admin.from("receipt_settings").select("terms").eq("id", true).maybeSingle();
  receipt.terms = Array.isArray(termsRow.data?.terms)
    ? normalizeReceiptTerms(termsRow.data.terms.map((line: unknown) => String(line ?? "")))
    : DEFAULT_RECEIPT_TERMS;
  if (!receipt.terms.length) receipt.terms = DEFAULT_RECEIPT_TERMS;
  return receipt;
}

function pdfResponse(bytes: Uint8Array, fileName: string) {
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${fileName}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}

/** Customer opens this link from WhatsApp. The signature stops guessed bill ids. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const orderId = String(url.searchParams.get("orderId") ?? "").trim();
  const sig = String(url.searchParams.get("sig") ?? "").trim();
  if (!orderId || !billPdfSignatureOk(orderId, sig)) {
    return NextResponse.json({ error: "This bill link is not valid." }, { status: 404 });
  }

  try {
    const receipt = await receiptForOrder(getSupabaseAdmin(), orderId);
    if (!receipt) return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    const bytes = await buildBillPdf(receipt);
    return pdfResponse(bytes, billPdfFileName(receipt.billNo));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not make the bill PDF";
    console.error("[messages/bill-pdf] open failed", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Staff: make the WhatsApp link for this bill's tax-invoice PDF. */
export async function POST(request: Request) {
  let body: { orderId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    await requireStaff(request, ["admin", "manager", "staff"]);
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }

  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return NextResponse.json({ error: "Which bill?" }, { status: 400 });

  try {
    const receipt = await receiptForOrder(getSupabaseAdmin(), orderId);
    if (!receipt) return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    const fileName = billPdfFileName(receipt.billNo);
    const url = `${publicRequestOrigin(request)}/api/messages/bill-pdf?orderId=${encodeURIComponent(orderId)}&sig=${billPdfSignature(orderId)}`;
    return NextResponse.json({ url, fileName, billNo: receipt.billNo });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not make the bill PDF";
    console.error("[messages/bill-pdf] failed", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
