import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryGrid } from "@/components/CategoryGrid";
import { DepartmentPills } from "@/components/DepartmentPills";
import { ExploreBanners } from "@/components/ExploreBanners";
import { ProductCard } from "@/components/ProductCard";
import { StoreHeader } from "@/components/StoreHeader";
import { productMatchesDepartment } from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForDepartment } from "@/lib/catalog";
import { useLayoutWidth } from "@/lib/layout";
import { useShopStore } from "@/store/useShopStore";

export default function HomeScreen() {
  const { products, categories, loading, error, refresh } = useCatalog();
  const department = useShopStore((state) => state.department);
  const searchQuery = useShopStore((state) => state.searchQuery);
  const setSearchQuery = useShopStore((state) => state.setSearchQuery);
  const width = useLayoutWidth();
  const cardWidth = (width - 44) / 2;

  const liveCategories = useMemo(
    () => categoriesForDepartment(department, categories),
    [department, categories]
  );

  const scopedProducts = useMemo(
    () => products.filter((product) => productMatchesDepartment(product, department)),
    [products, department]
  );

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = query
      ? scopedProducts.filter(
          (product) =>
            product.name.toLowerCase().includes(query) ||
            product.brand.toLowerCase().includes(query) ||
            product.variants.some((variant) => variant.color.toLowerCase().includes(query))
        )
      : scopedProducts;

    return [...list]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10);
  }, [scopedProducts, searchQuery]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StoreHeader />
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
        contentContainerStyle={styles.content}
      >
        <DepartmentPills />
        {error ? (
          <View style={styles.message}>
            <Text style={styles.messageTitle}>Could not load the shop</Text>
            <Text style={styles.messageBody}>{error}</Text>
            <Pressable onPress={refresh} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <ExploreBanners department={department} categories={liveCategories} />
            <View style={styles.section}>
              <Text style={styles.heading}>
                {department} · New Arrivals
                <Text style={styles.count}> ({filteredProducts.length})</Text>
              </Text>
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery("")}>
                  <Text style={styles.clear}>Clear search</Text>
                </Pressable>
              ) : null}
              {loading ? (
                <ActivityIndicator color={colors.brand} style={{ marginTop: 24 }} />
              ) : filteredProducts.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyText}>
                    {searchQuery
                      ? "No matches for your search."
                      : `Nothing tagged for ${department} yet.`}
                  </Text>
                </View>
              ) : (
                <View style={styles.grid}>
                  {filteredProducts.map((product) => (
                    <View key={product.id} style={{ width: cardWidth }}>
                      <ProductCard product={product} />
                    </View>
                  ))}
                </View>
              )}
            </View>
            <CategoryGrid department={department} categories={liveCategories} />
            <View style={styles.footer}>
              <Text style={styles.footerText}>Homegrown Indian brand</Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 28 },
  section: { paddingHorizontal: 16, paddingTop: 22 },
  heading: {
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.text,
  },
  count: {
    fontSize: 13,
    fontWeight: "500",
    color: colors.textSubtle,
  },
  clear: {
    marginTop: 6,
    color: colors.brand,
    fontSize: 12,
    fontWeight: "700",
  },
  grid: {
    marginTop: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  empty: {
    marginTop: 16,
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  emptyText: {
    textAlign: "center",
    color: colors.textMuted,
    fontWeight: "600",
  },
  message: {
    margin: 16,
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.surface,
    gap: 8,
  },
  messageTitle: { fontWeight: "800", color: colors.text, fontSize: 16 },
  messageBody: { color: colors.textMuted, lineHeight: 20 },
  retry: {
    alignSelf: "flex-start",
    marginTop: 8,
    backgroundColor: colors.brand,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  retryText: { color: colors.white, fontWeight: "800" },
  footer: {
    marginTop: 20,
    backgroundColor: colors.rose,
    paddingVertical: 12,
  },
  footerText: {
    textAlign: "center",
    color: colors.white,
    fontWeight: "900",
    letterSpacing: 2.4,
    textTransform: "uppercase",
    fontSize: 11,
  },
});
