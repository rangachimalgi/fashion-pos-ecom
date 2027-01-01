import {
  DEPARTMENT_CATEGORIES,
  getCategoriesForDepartment,
  type CategoryMeta,
  type StoreDepartment,
  type StoreScope,
} from "@/constants/categories";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { CompleteProduct, ProductVariant } from "@/types/product";

export type StoreCategoryRow = {
  id: string;
  department: StoreDepartment;
  name: string;
  slug: string;
  image_url: string | null;
  sort_order: number;
};

function seedMeta(department: StoreDepartment, name: string): CategoryMeta | undefined {
  return DEPARTMENT_CATEGORIES[department].find(
    (category) =>
      category.id.toLowerCase() === name.toLowerCase() ||
      category.label.toLowerCase() === name.toLowerCase()
  );
}

export function rowToCategoryMeta(row: StoreCategoryRow): CategoryMeta {
  const seed = seedMeta(row.department, row.name);
  return {
    id: row.name,
    label: row.name,
    image: row.image_url || seed?.image || "/categories/tshirts.jpg",
    accent: seed?.accent ?? "#BB802A",
    accentSoft: seed?.accentSoft ?? "#F6E7D0",
    tagline: seed?.tagline ?? "",
  };
}

export function categoriesForDepartment(
  department: StoreDepartment,
  rows: StoreCategoryRow[] | null
): CategoryMeta[] {
  if (rows == null || rows.length === 0) {
    return [...getCategoriesForDepartment(department)];
  }
  return rows.filter((row) => row.department === department).map(rowToCategoryMeta);
}

export function categoriesForScope(
  scope: StoreScope,
  rows: StoreCategoryRow[] | null
): CategoryMeta[] {
  if (scope !== "All") return categoriesForDepartment(scope, rows);

  const seen = new Set<string>();
  const list: CategoryMeta[] = [];
  for (const department of ["Men", "Women", "Kids"] as const) {
    for (const category of categoriesForDepartment(department, rows)) {
      const key = category.label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(category);
    }
  }
  return list;
}

function catalogError(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return new Error(error.message);
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message?: unknown }).message ?? "").trim();
    if (message) return new Error(message);
  }
  return new Error(fallback);
}

export async function fetchCatalog(): Promise<{
  products: CompleteProduct[];
  categories: StoreCategoryRow[];
}> {
  if (!isSupabaseConfigured) {
    throw new Error("Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to mobile/.env");
  }

  const [productsResult, categoriesResult] = await Promise.all([
    supabase.from("products").select("*, product_variants(*)"),
    supabase
      .from("product_categories")
      .select("id, department, name, slug, image_url, sort_order")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (productsResult.error) {
    throw catalogError(productsResult.error, "Could not load products.");
  }

  if (!productsResult.data) {
    throw new Error("The shop returned no product data.");
  }

  const products =
    (productsResult.data
      ?.filter((item: Record<string, unknown>) => !item.pos_only)
      .map((item: Record<string, unknown>) => ({
        ...item,
        variants: (item.product_variants as ProductVariant[]) || [],
      })) as CompleteProduct[]) || [];

  return {
    products,
    categories: categoriesResult.error ? [] : ((categoriesResult.data ?? []) as StoreCategoryRow[]),
  };
}

export async function fetchProduct(id: string): Promise<CompleteProduct | null> {
  if (!isSupabaseConfigured) {
    throw new Error("Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to mobile/.env");
  }

  const { data, error } = await supabase
    .from("products")
    .select("*, product_variants(*)")
    .eq("id", id)
    .single();

  if (error) throw catalogError(error, "Could not load this product.");
  if (!data || data.pos_only) return null;

  return {
    ...data,
    variants: data.product_variants || [],
  } as CompleteProduct;
}
