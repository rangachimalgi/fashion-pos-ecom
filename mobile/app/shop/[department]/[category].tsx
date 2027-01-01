import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { PageHeader } from "@/components/PageHeader";
import { ProductGrid } from "@/components/ProductGrid";
import { SortFilterBar, type SortKey } from "@/components/SortFilterBar";
import {
  parseScopeSlug,
  productMatchesDepartment,
  productMatchesProductCategory,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForScope } from "@/lib/catalog";
import { productStock } from "@/lib/stock";
import { useShopStore } from "@/store/useShopStore";

export default function ShopCategoryScreen() {
  const params = useLocalSearchParams<{ department: string; category: string }>();
  const scope = parseScopeSlug(String(params.department ?? ""));
  const { products, categories, loading } = useCatalog();
  const searchQuery = useShopStore((state) => state.searchQuery);
  const categorySlug = String(params.category ?? "").toLowerCase().replace(/[\s_-]/g, "");
  const showAll = categorySlug === "all";
  const [sort, setSort] = useState<SortKey>("recommended");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);

  const liveCategories = scope ? categoriesForScope(scope, categories) : [];
  const category = liveCategories.find((item) => {
    return (
      item.id.toLowerCase().replace(/[\s_-]/g, "") === categorySlug ||
      item.label.toLowerCase().replace(/[\s_-]/g, "") === categorySlug
    );
  });

  const list = useMemo(() => {
    if (!scope) return [];
    if (!showAll && !category) return [];
    const query = searchQuery.trim().toLowerCase();
    const filtered = products.filter((product) => {
      if (!productMatchesDepartment(product, scope)) return false;
      if (!showAll && category && !productMatchesProductCategory(product, category.id)) {
        return false;
      }
      if (inStockOnly && productStock(product) <= 0) return false;
      if (!query) return true;
      return (
        product.name.toLowerCase().includes(query) ||
        product.brand.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sort === "price-asc") return a.base_price - b.base_price;
      if (sort === "price-desc") return b.base_price - a.base_price;
      if (sort === "newest") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return 0;
    });
  }, [products, scope, category, searchQuery, showAll, inStockOnly, sort]);

  const title = scope
    ? showAll
      ? scope === "All"
        ? "All styles"
        : `All ${scope}`
      : category
        ? category.label
        : "Shop"
    : "Shop";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <PageHeader
        title={title}
        subtitle={loading ? "Loading" : `${list.length} ${list.length === 1 ? "style" : "styles"}`}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
        ) : list.length === 0 ? (
          <Text style={styles.empty}>No pieces in this category yet.</Text>
        ) : (
          <ProductGrid products={list} showAdd />
        )}
      </ScrollView>
      <SortFilterBar
        sortOpen={sortOpen}
        filterOpen={filterOpen}
        sort={sort}
        inStockOnly={inStockOnly}
        onOpenSort={() => {
          setFilterOpen(false);
          setSortOpen(true);
        }}
        onOpenFilter={() => {
          setSortOpen(false);
          setFilterOpen(true);
        }}
        onClose={() => {
          setSortOpen(false);
          setFilterOpen(false);
        }}
        onSort={setSort}
        onToggleStock={() => setInStockOnly((value) => !value)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  content: { paddingTop: 12, paddingBottom: 84 },
  empty: { textAlign: "center", color: colors.textMuted, marginTop: 40 },
});
