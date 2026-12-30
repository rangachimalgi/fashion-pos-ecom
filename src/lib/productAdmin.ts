import { supabase } from "@/lib/supabaseClient";
import type { CompleteProduct, ProductVariant } from "@/types/product";

export const LOW_STOCK_THRESHOLD = 5;

export type StockStatus = "out" | "low" | "in";

export function normalizeScanCode(value: string) {
  return value.trim().replace(/\s+/g, "");
}

/** Store-made code when the invoice has no EAN. Not a GS1 890 barcode. */
export function generateStoreBarcode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `EV${Date.now().toString(36)}${hex}`.toUpperCase().slice(0, 18);
}

export function mutationHint(message: string, code?: string) {
  const lower = message.toLowerCase();
  if (lower.includes("policy") || code === "42501") {
    return "\n\nRun supabase/migrations/004_admin_product_mutations.sql in the Supabase SQL Editor.";
  }
  if (code === "23505" || lower.includes("duplicate") || lower.includes("unique")) {
    return "\n\nThat EAN / barcode is already on another size row.";
  }
  if (
    lower.includes("category") ||
    lower.includes("department") ||
    lower.includes("image_urls") ||
    lower.includes("style_code") ||
    lower.includes("cost_price") ||
    code === "PGRST204"
  ) {
    return "\n\nMissing DB columns. Run the latest files in supabase/migrations/ in the Supabase SQL Editor.";
  }
  return "";
}

export async function uploadProductImages(files: File[]): Promise<string[]> {
  const uploaded: string[] = [];

  for (const imageFile of files) {
    const fileExtension = imageFile.name.split(".").pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExtension}`;
    const filePath = `catalog/${fileName}`;

    const { error: storageError } = await supabase.storage
      .from("product-images")
      .upload(filePath, imageFile);

    if (storageError) throw storageError;

    const { data: urlData } = supabase.storage.from("product-images").getPublicUrl(filePath);
    uploaded.push(urlData.publicUrl);
  }

  return uploaded;
}

export function totalStock(product: Pick<CompleteProduct, "variants">): number {
  return product.variants.reduce((sum, variant) => sum + (variant.stock_quantity || 0), 0);
}

/** Written on products the old sales import created so a past bill could be saved. */
export const OLD_BILL_STOCK_NOTE = "Brought in from an old bill";

const PRODUCT_PAGE = 1000;

/**
 * Old bill stock: kept so past sales can still open the code, with nothing
 * left on the shelf. A real product that sold out stays active stock.
 * If one of these codes is later restocked, it becomes active again.
 */
export function isOldBillStock(
  product: Pick<CompleteProduct, "description" | "variants">
): boolean {
  return (
    (product.description ?? "").trim() === OLD_BILL_STOCK_NOTE &&
    totalStock(product) <= 0
  );
}

export function productMatchesQuery(product: CompleteProduct, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;

  const style = product.style_code?.toLowerCase() ?? "";
  const codes = product.variants
    .map((variant) => variant.barcode?.toLowerCase() ?? "")
    .join(" ");

  return (
    product.name.toLowerCase().includes(query) ||
    product.brand.toLowerCase().includes(query) ||
    (product.category?.toLowerCase().includes(query) ?? false) ||
    (product.department?.toLowerCase().includes(query) ?? false) ||
    style.includes(query) ||
    codes.includes(query)
  );
}

/** Catalog and hang tags need every product. PostgREST returns at most 1000 rows. */
export async function fetchAdminProducts(): Promise<CompleteProduct[]> {
  const products: CompleteProduct[] = [];

  for (let start = 0; start < 50_000; start += PRODUCT_PAGE) {
    const { data, error } = await supabase
      .from("products")
      .select("*, product_variants(*)")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + PRODUCT_PAGE - 1);

    if (error) throw error;

    const batch = ((data ?? []) as Array<Record<string, unknown>>).map((item) => ({
      ...item,
      variants: (item.product_variants as ProductVariant[]) || [],
    })) as CompleteProduct[];

    products.push(...batch);
    if (batch.length < PRODUCT_PAGE) break;
  }

  return products;
}

export function stockStatus(quantity: number): StockStatus {
  if (quantity <= 0) return "out";
  if (quantity <= LOW_STOCK_THRESHOLD) return "low";
  return "in";
}

export function variantSummary(variants: ProductVariant[]): string {
  if (!variants.length) return "No sizes";

  const sizes = [...new Set(variants.map((variant) => variant.size).filter(Boolean))];
  const colors = [...new Set(variants.map((variant) => variant.color).filter(Boolean))];
  const codes = variants
    .map((variant) => variant.barcode)
    .filter(Boolean)
    .slice(0, 2);
  const sizePart = sizes.join(" · ");
  const colorPart = colors.slice(0, 3).join(", ");
  const extra = colors.length > 3 ? ` +${colors.length - 3}` : "";
  const codePart = codes.length
    ? ` · ${codes.join(" · ")}${variants.length > 2 ? "…" : ""}`
    : "";

  const base = colorPart ? `${sizePart} · ${colorPart}${extra}` : sizePart;
  return `${base}${codePart}`;
}

