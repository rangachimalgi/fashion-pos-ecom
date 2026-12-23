import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchCatalog, type StoreCategoryRow } from "@/lib/catalog";
import type { CompleteProduct } from "@/types/product";

type CatalogContextValue = {
  products: CompleteProduct[];
  categories: StoreCategoryRow[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const CatalogContext = createContext<CatalogContextValue | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<CompleteProduct[]>([]);
  const [categories, setCategories] = useState<StoreCategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const next = await fetchCatalog();
        setProducts(next.products);
        setCategories(next.categories);
        setLoading(false);
        return;
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }

    const message =
      lastError instanceof Error
        ? lastError.message
        : lastError && typeof lastError === "object" && "message" in lastError
          ? String((lastError as { message?: unknown }).message ?? "")
          : "";
    console.error("[catalog]", lastError);
    setError(message.trim() || "Could not load the catalog.");
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ products, categories, loading, error, refresh }),
    [products, categories, loading, error, refresh]
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const value = useContext(CatalogContext);
  if (!value) throw new Error("useCatalog must be used inside CatalogProvider");
  return value;
}
