import type { CompleteProduct, Product, ProductVariant } from "@/types/product";

export function productStock(
  product: Pick<CompleteProduct, "variants"> | Product | null | undefined
): number {
  if (!product || !("variants" in product) || !product.variants) return 0;
  return product.variants.reduce(
    (sum, variant) => sum + Math.max(0, Number(variant.stock_quantity) || 0),
    0
  );
}

export function firstInStockVariant(
  product: Pick<CompleteProduct, "variants"> | null | undefined
): ProductVariant | null {
  if (!product?.variants?.length) return null;
  return product.variants.find((variant) => variant.stock_quantity > 0) ?? null;
}

export function isOutOfStock(
  product: Pick<CompleteProduct, "variants"> | Product | null | undefined
): boolean {
  return productStock(product) <= 0;
}
