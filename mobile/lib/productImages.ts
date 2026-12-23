import type { ImageSource } from "expo-image";
import type { Product } from "@/types/product";

const LOCAL_CATEGORY_IMAGES: Record<string, number> = {
  "tshirts.jpg": require("../assets/categories/tshirts.jpg"),
  "shirts.jpg": require("../assets/categories/shirts.jpg"),
  "jeans.jpg": require("../assets/categories/jeans.jpg"),
  "hoodies.jpg": require("../assets/categories/hoodies.jpg"),
};

export function getProductImages(
  product: Pick<Product, "image_url" | "image_urls">
): string[] {
  if (product.image_urls?.length) {
    return product.image_urls.filter(Boolean);
  }
  if (product.image_url) return [product.image_url];
  return [];
}

export function getProductPrimaryImage(
  product: Pick<Product, "image_url" | "image_urls">
): string | null {
  return getProductImages(product)[0] ?? null;
}

export function resolveImageSource(image: string | null | undefined): ImageSource | number {
  if (!image) return LOCAL_CATEGORY_IMAGES["tshirts.jpg"];
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return { uri: image };
  }

  const file = image.split("/").pop() ?? "";
  return LOCAL_CATEGORY_IMAGES[file] ?? { uri: image };
}
