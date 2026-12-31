import { createHmac, timingSafeEqual } from "crypto";

function secret() {
  const value = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!value) throw new Error("Missing SUPABASE_SECRET_KEY");
  return value;
}

export function billPdfSignature(orderId: string) {
  return createHmac("sha256", secret()).update(`bill-pdf:${orderId}`).digest("hex");
}

export function billPdfSignatureOk(orderId: string, sig: string) {
  if (!/^[0-9a-f]{64}$/i.test(sig)) return false;
  const expected = Buffer.from(billPdfSignature(orderId), "hex");
  const given = Buffer.from(sig, "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function publicRequestOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}
