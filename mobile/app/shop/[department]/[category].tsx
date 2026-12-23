import { useMemo } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { ProductGrid } from "@/components/ProductGrid";
import { StoreHeader } from "@/components/StoreHeader";
import {
  parseDepartmentSlug,
  productMatchesDepartment,
  productMatchesProductCategory,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForDepartment } from "@/lib/catalog";
import { useShopStore } from "@/store/useShopStore";

export default function ShopCategoryScreen() {
  const params = useLocalSearchParams<{ department: string; category: string }>();
  const department = parseDepartmentSlug(String(params.department ?? ""));
  const { products, categories, loading } = useCatalog();
  const searchQuery = useShopStore((state) => state.searchQuery);
  const categorySlug = String(params.category ?? "").toLowerCase().replace(/[\s_-]/g, "");
  const showAll = categorySlug === "all";

  const liveCategories = department
    ? categoriesForDepartment(department, categories)
    : [];
  const category = liveCategories.find((item) => {
    return (
      item.id.toLowerCase().replace(/[\s_-]/g, "") === categorySlug ||
      item.label.toLowerCase().replace(/[\s_-]/g, "") === categorySlug
    );
  });

  const list = useMemo(() => {
    if (!department) return [];
    if (!showAll && !category) return [];
    const query = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (!productMatchesDepartment(product, department)) return false;
      if (!showAll && category && !productMatchesProductCategory(product, category.id)) {
        return false;
      }
      if (!query) return true;
      return (
        product.name.toLowerCase().includes(query) ||
        product.brand.toLowerCase().includes(query)
      );
    });
  }, [products, department, category, searchQuery, showAll]);

  const title = department
    ? showAll
      ? `All ${department}`
      : category
        ? `${department} ${category.label}`
        : "Shop"
    : "Shop";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StoreHeader showBack title={title} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.count}>
          {loading ? "Loading" : `${list.length} ${list.length === 1 ? "style" : "styles"}`}
        </Text>
        {loading ? (
          <ActivityIndicator color={colors.brand} />
        ) : list.length === 0 ? (
          <Text style={styles.empty}>No pieces in this category yet.</Text>
        ) : (
          <ProductGrid products={list} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 32 },
  count: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  empty: { textAlign: "center", color: colors.textMuted, marginTop: 40 },
});
