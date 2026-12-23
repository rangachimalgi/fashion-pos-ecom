import { useEffect, useMemo, useState } from "react";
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
import { useRouter } from "expo-router";
import { CategoryChips } from "@/components/CategoryChips";
import { DepartmentPills } from "@/components/DepartmentPills";
import { ExploreBanners } from "@/components/ExploreBanners";
import { ProductGrid } from "@/components/ProductGrid";
import { StoreHeader } from "@/components/StoreHeader";
import {
  categoryToSlug,
  departmentToSlug,
  productMatchesDepartment,
  productMatchesProductCategory,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForDepartment } from "@/lib/catalog";
import { useShopStore } from "@/store/useShopStore";

const HOME_PRODUCT_LIMIT = 10;

export default function HomeScreen() {
  const router = useRouter();
  const { products, categories, loading, error, refresh } = useCatalog();
  const department = useShopStore((state) => state.department);
  const searchQuery = useShopStore((state) => state.searchQuery);
  const setSearchQuery = useShopStore((state) => state.setSearchQuery);
  const [chip, setChip] = useState("new");

  useEffect(() => {
    setChip("new");
  }, [department]);

  const liveCategories = useMemo(
    () => categoriesForDepartment(department, categories),
    [department, categories]
  );

  const chips = useMemo(
    () => [
      { id: "new", label: "New" },
      ...liveCategories.map((category) => ({
        id: category.id,
        label: category.label,
      })),
    ],
    [liveCategories]
  );

  const scopedProducts = useMemo(
    () => products.filter((product) => productMatchesDepartment(product, department)),
    [products, department]
  );

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = scopedProducts.filter((product) => {
      if (chip !== "new" && !productMatchesProductCategory(product, chip)) return false;
      if (!query) return true;
      return (
        product.name.toLowerCase().includes(query) ||
        product.brand.toLowerCase().includes(query) ||
        product.variants.some((variant) => variant.color.toLowerCase().includes(query))
      );
    });

    return [...list].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [scopedProducts, searchQuery, chip]);

  const visibleProducts = searchQuery
    ? filteredProducts
    : filteredProducts.slice(0, HOME_PRODUCT_LIMIT);
  const hasMore = !searchQuery && filteredProducts.length > HOME_PRODUCT_LIMIT;
  const viewAllHref =
    chip === "new"
      ? `/shop/${departmentToSlug(department)}/all`
      : `/shop/${departmentToSlug(department)}/${categoryToSlug(chip)}`;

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
            <CategoryChips
              items={chips}
              selected={chip}
              onSelect={setChip}
            />
            <View style={styles.sectionHead}>
              <Text style={styles.heading}>
                {searchQuery ? "Search results" : chip === "new" ? "New Arrivals" : chip}
              </Text>
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery("")}>
                  <Text style={styles.clear}>Clear search</Text>
                </Pressable>
              ) : null}
            </View>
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
              <>
                <ProductGrid products={visibleProducts} />
                {hasMore ? (
                  <Pressable
                    onPress={() => router.push(viewAllHref as never)}
                    style={styles.viewAll}
                  >
                    <Text style={styles.viewAllText}>
                      View all {filteredProducts.length} styles
                    </Text>
                  </Pressable>
                ) : null}
              </>
            )}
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
  sectionHead: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heading: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: colors.text,
  },
  clear: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: "700",
  },
  viewAll: {
    marginHorizontal: 12,
    marginTop: 4,
    height: 46,
    borderWidth: 1,
    borderColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.text,
  },
  empty: {
    marginHorizontal: 12,
    padding: 28,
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
  },
  retryText: { color: colors.white, fontWeight: "800" },
  footer: {
    marginTop: 28,
    backgroundColor: colors.brand,
    paddingVertical: 12,
  },
  footerText: {
    textAlign: "center",
    color: colors.white,
    fontWeight: "800",
    letterSpacing: 1.6,
    textTransform: "uppercase",
    fontSize: 11,
  },
});
