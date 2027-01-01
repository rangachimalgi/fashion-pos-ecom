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
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { BrandRail } from "@/components/BrandRail";
import { CategoryRail } from "@/components/CategoryRail";
import { DepartmentTabs } from "@/components/DepartmentTabs";
import { HeroCarousel } from "@/components/HeroCarousel";
import { HomeHeader } from "@/components/HomeHeader";
import { ProductGrid } from "@/components/ProductGrid";
import { PromoStrip } from "@/components/PromoStrip";
import {
  categoryToSlug,
  departmentToSlug,
  productMatchesDepartment,
} from "@/constants/categories";
import { colors, radius } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForScope } from "@/lib/catalog";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import { useShopStore } from "@/store/useShopStore";

export default function HomeScreen() {
  const router = useRouter();
  const { products, categories, loading, error, refresh } = useCatalog();
  const homeScope = useShopStore((state) => state.homeScope);
  const searchQuery = useShopStore((state) => state.searchQuery);
  const setSearchQuery = useShopStore((state) => state.setSearchQuery);

  const liveCategories = useMemo(
    () => categoriesForScope(homeScope, categories),
    [homeScope, categories]
  );

  const scopedProducts = useMemo(
    () => products.filter((product) => productMatchesDepartment(product, homeScope)),
    [products, homeScope]
  );

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = scopedProducts.filter((product) => {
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
  }, [scopedProducts, searchQuery]);

  const featured = filteredProducts[0] ?? scopedProducts[0] ?? null;
  const spotlight = filteredProducts.slice(0, 6);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <HomeHeader />
      <DepartmentTabs />
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
        contentContainerStyle={styles.content}
      >
        {error ? (
          <View style={styles.message}>
            <Text style={styles.messageTitle}>Could not load the shop</Text>
            <Text style={styles.messageBody}>{error}</Text>
            <Pressable onPress={refresh} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : searchQuery ? (
          <>
            <View style={styles.sectionHead}>
              <Text style={styles.heading}>Search results</Text>
              <Pressable onPress={() => setSearchQuery("")}>
                <Text style={styles.clear}>Clear</Text>
              </Pressable>
            </View>
            {loading ? (
              <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
            ) : filteredProducts.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>No matches for your search.</Text>
              </View>
            ) : (
              <ProductGrid products={filteredProducts} showAdd />
            )}
          </>
        ) : (
          <>
            <CategoryRail scope={homeScope} categories={liveCategories} />
            <HeroCarousel
              scope={homeScope}
              categories={liveCategories}
              products={scopedProducts}
            />
            <PromoStrip />

            <View style={styles.focus}>
              <Text style={styles.focusTitle}>In Focus For You</Text>
              <Text style={styles.focusSub}>The week's freshest styles</Text>
            </View>

            {featured ? (
              <Pressable
                style={styles.trend}
                onPress={() => router.push(`/product/${featured.id}`)}
              >
                <Text style={styles.trendKicker}>TRENDING NOW</Text>
                <Image
                  source={resolveImageSource(getProductPrimaryImage(featured))}
                  style={styles.trendImage}
                  contentFit="cover"
                />
                <View style={styles.trendCopy}>
                  <Text style={styles.trendBrand}>{featured.brand}</Text>
                  <Text style={styles.trendName}>{featured.name}</Text>
                  <Text style={styles.trendMeta}>Everyday styles, ready to wear</Text>
                </View>
              </Pressable>
            ) : null}

            <BrandRail products={scopedProducts} />

            <View style={styles.sectionHead}>
              <Text style={styles.heading}>
                {homeScope === "All" ? "New Arrivals" : `${homeScope} picks`}
              </Text>
              <Pressable
                onPress={() =>
                  router.push(`/shop/${departmentToSlug(homeScope)}/all` as never)
                }
              >
                <Text style={styles.clear}>View all</Text>
              </Pressable>
            </View>

            {loading ? (
              <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
            ) : spotlight.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>
                  {homeScope === "All"
                    ? "No styles in the shop yet."
                    : `Nothing tagged for ${homeScope} yet.`}
                </Text>
              </View>
            ) : (
              <ProductGrid products={spotlight} />
            )}

            {liveCategories.length > 0 ? (
              <View style={styles.moreCats}>
                {liveCategories.slice(0, 4).map((category) => (
                  <Pressable
                    key={category.id}
                    style={styles.moreCat}
                    onPress={() =>
                      router.push(
                        `/shop/${departmentToSlug(homeScope)}/${categoryToSlug(category.id)}` as never
                      )
                    }
                  >
                    <Text style={styles.moreCatText}>{category.label}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingBottom: 28 },
  sectionHead: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heading: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
  },
  clear: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  empty: {
    marginHorizontal: 12,
    padding: 28,
    backgroundColor: colors.white,
    borderRadius: radius.md,
  },
  emptyText: {
    textAlign: "center",
    color: colors.textMuted,
    fontWeight: "600",
  },
  message: {
    margin: 16,
    padding: 20,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    gap: 8,
  },
  messageTitle: { fontWeight: "800", color: colors.text, fontSize: 16 },
  messageBody: { color: colors.textMuted, lineHeight: 20 },
  retry: {
    alignSelf: "flex-start",
    marginTop: 8,
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.sm,
  },
  retryText: { color: colors.white, fontWeight: "800" },
  focus: { paddingTop: 10, paddingBottom: 12, alignItems: "center" },
  focusTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
  focusSub: { marginTop: 4, fontSize: 13, color: colors.textMuted },
  trend: {
    marginHorizontal: 12,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.white,
  },
  trendKicker: {
    textAlign: "center",
    paddingVertical: 10,
    letterSpacing: 3,
    fontSize: 12,
    fontWeight: "700",
    color: colors.textMuted,
  },
  trendImage: { width: "100%", height: 280, backgroundColor: colors.surface },
  trendCopy: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 18,
  },
  trendBrand: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 8,
  },
  trendName: {
    marginTop: 4,
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 8,
  },
  trendMeta: {
    marginTop: 2,
    color: "rgba(255,255,255,0.92)",
    fontSize: 13,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 8,
  },
  moreCats: {
    paddingHorizontal: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  moreCat: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
  moreCatText: { fontSize: 12, fontWeight: "700", color: colors.text },
});
