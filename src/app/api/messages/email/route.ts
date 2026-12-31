import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { AuthError, requireStaff } from "@/lib/serverAuth";
import { getAdminOrder } from "@/lib/adminOrders";
import { buildPosReceiptFromOrder } from "@/lib/posReceipt";
import { DEFAULT_RECEIPT_TERMS, normalizeReceiptTerms } from "@/lib/receiptSettings";
import { billPdfFileName, buildBillPdf } from "@/lib/billPdf";
import {
  MESSAGE_KINDS,
  billPdfEmailText,
  emailHtml,
  toCustomer,
  toIssuedCoupon,
  validateEmail,
  type MessageKind,
} from "@/lib/messaging";

/**
 * Sends a bill email with the tax-invoice PDF attached, through Gmail
 * (GMAIL_USER + GMAIL_APP_PASSWORD). Birthday, anniversary, and offer emails
 * are turned off.
 */
export async function POST(request: Request) {
  let body: { kind?: string; phone?: string; email?: string | null; orderId?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const kind = body.kind as MessageKind;
  if (!MESSAGE_KINDS.includes(kind)) {
    return NextResponse.json({ error: "Unknown message type" }, { status: 400 });
  }
  if (kind !== "BILL") {
    return NextResponse.json({ error: "Only bill emails are sent now." }, { status: 400 });
  }

  const gmailUser = process.env.GMAIL_USER?.trim();
  // Google shows App Passwords as "abcd efgh ijkl mnop"; SMTP wants the 16 letters only.
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!gmailUser || !gmailPass) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === "production"
            ? "Email is not set up on the live site. Add GMAIL_USER and GMAIL_APP_PASSWORD in Netlify → Site configuration → Environment variables, then redeploy."
            : "Email is not set up. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local (a Gmail App Password, not the normal password) and restart the server.",
      },
      { status: 503 }
    );
  }

  let userId: string;
  try {
    ({ userId } = await requireStaff(request, kind === "BILL" ? ["admin", "manager", "staff"] : ["admin"]));
  } catch (err) {
    if (err instanceof AuthError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }

  const admin = getSupabaseAdmin();
  const phone = String(body.phone ?? "").replace(/\D/g, "").slice(-10);
  let email = String(body.email ?? "").trim().toLowerCase();
  let name = "";
  let couponCode: string | null = null;

  const log = (status: "SENT" | "FAILED", error?: string) =>
    admin.from("message_log").insert({
      kind,
      channel: "EMAIL",
      phone: phone || null,
      email: email || null,
      customer_name: name || null,
      order_id: body.orderId ?? null,
      coupon_code: couponCode,
      status,
      error: error?.slice(0, 500) ?? null,
      sent_by: userId,
    });

  try {
    const { data: customerRow } = await admin.from("customers").select("*").eq("phone", phone).maybeSingle();
    const customer = toCustomer(customerRow as Record<string, unknown> | null);
    name = customer?.name ?? "";
    if (!email) email = customer?.email ?? "";
    if (!email) {
      return NextResponse.json({ error: "No email saved for this customer." }, { status: 400 });
    }
    const emailProblem = validateEmail(email);
    if (emailProblem) return NextResponse.json({ error: emailProblem }, { status: 400 });

    if (kind !== "BILL" && !customer?.marketing_opt_in) {
      return NextResponse.json(
        { error: "This customer hasn't agreed to receive offers." },
        { status: 400 }
      );
    }

    if (!body.orderId) return NextResponse.json({ error: "Which bill?" }, { status: 400 });
    const order = await getAdminOrder(admin, body.orderId);
    if (!order) return NextResponse.json({ error: "Bill not found" }, { status: 404 });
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
    name = order.shipping?.customer_name || name;

    const issued = await admin.rpc("_issue_customer_coupon", {
      p_kind: "BILL",
      p_phone: phone,
      p_order_id: body.orderId,
    });
    if (issued.error) throw new Error(issued.error.message);
    const coupon = toIssuedCoupon(issued.data);
    couponCode = coupon?.code ?? null;

    const text = billPdfEmailText({ name, billNo: receipt.billNo, coupon });
    const subject = `Your bill from Eshwari Vastra · ${receipt.billNo}`;
    const boxes = coupon ? [{ label: "Next-visit gift", coupon }] : [];
    const pdf = await buildBillPdf(receipt);

    const transport = nodemailer.createTransport({
      service: "gmail",
      auth: { user: gmailUser, pass: gmailPass },
    });
    await transport.sendMail({
      from: `"${process.env.MAIL_FROM_NAME || "Eshwari Vastra"}" <${gmailUser}>`,
      to: email,
      subject,
      text,
      html: emailHtml(text, boxes),
      attachments: [
        {
          filename: billPdfFileName(receipt.billNo),
          content: Buffer.from(pdf),
          contentType: "application/pdf",
        },
      ],
    });

    await log("SENT");
    return NextResponse.json({ ok: true, to: email, coupon: couponCode });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Email could not be sent";
    console.error("[messages/email] failed", err);
    await log("FAILED", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
