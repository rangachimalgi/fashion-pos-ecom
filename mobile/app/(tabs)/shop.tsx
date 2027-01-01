import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryChips } from "@/components/CategoryChips";
import { PageHeader } from "@/components/PageHeader";
import { ProductGrid } from "@/components/ProductGrid";
import { SortFilterBar, type SortKey } from "@/components/SortFilterBar";
import {
  productMatchesDepartment,
  productMatchesProductCategory,
  type StoreDepartment,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForDepartment } from "@/lib/catalog";
import { resolveImageSource } from "@/lib/productImages";
import { productStock } from "@/lib/stock";
import { useShopStore } from "@/store/useShopStore";

const SIDEBAR: { id: StoreDepartment; label: string; image: string }[] = [
  { id: "Women", label: "Women's Wear", image: "/categories/shirts.jpg" },
  { id: "Men", label: "Men's Wear", image: "/categories/tshirts.jpg" },
  { id: "Kids", label: "Kids Wear", image: "/categories/hoodies.jpg" },
];

export default function ShopScreen() {
  const { products, categories, loading, error, refresh } = useCatalog();
  const department = useShopStore((state) => state.department);
  const setDepartment = useShopStore((state) => state.setDepartment);
  const searchQuery = useShopStore((state) => state.searchQuery);
  const [chip, setChip] = useState("all");
  const [sort, setSort] = useState<SortKey>("recommended");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);

  const liveCategories = useMemo(
    () => categoriesForDepartment(department, categories),
    [department, categories]
  );

  const chips = useMemo(
    () => [
      { id: "all", label: "All" },
      ...liveCategories.map((category) => ({
        id: category.id,
        label: category.label,
      })),
    ],
    [liveCategories]
  );

  const list = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = products.filter((product) => {
      if (!productMatchesDepartment(product, department)) return false;
      if (chip !== "all" && !productMatchesProductCategory(product, chip)) return false;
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
  }, [products, department, chip, inStockOnly, searchQuery, sort]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <PageHeader title="Categories" showBack />
      <View style={styles.body}>
        <View style={styles.sidebar}>
          {SIDEBAR.map((item) => {
            const active = item.id === department;
            return (
              <Pressable
                key={item.id}
                onPress={() => {
                  setDepartment(item.id);
                  setChip("all");
                }}
                style={[styles.sideItem, active && styles.sideItemActive]}
              >
                <View style={[styles.sideIcon, active && styles.sideIconActive]}>
                  <Image
                    source={resolveImageSource(item.image)}
                    style={styles.sideImage}
                    contentFit="cover"
                  />
                </View>
                <Text style={[styles.sideLabel, active && styles.sideLabelActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.main}>
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorTitle}>Could not load the shop</Text>
              <Text style={styles.errorBody}>{error}</Text>
              <Text style={styles.retry} onPress={refresh}>
                Try again
              </Text>
            </View>
          ) : (
            <>
              <CategoryChips items={chips} selected={chip} onSelect={setChip} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.circleScroller}
                contentContainerStyle={styles.circles}
              >
                {liveCategories.map((category) => {
                  const active = chip === category.id;
                  return (
                    <Pressable
                      key={category.id}
                      onPress={() => setChip(active ? "all" : category.id)}
                      style={styles.circleItem}
                    >
                      <View style={[styles.circle, active && styles.circleActive]}>
                        <Image
                          source={resolveImageSource(category.image)}
                          style={styles.circleImage}
                          contentFit="cover"
                        />
                      </View>
                      <Text
                        style={[styles.circleLabel, active && styles.circleLabelActive]}
                        numberOfLines={1}
                      >
                        {category.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <ScrollView contentContainerStyle={styles.gridWrap}>
                {loading ? (
                  <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
                ) : list.length === 0 ? (
                  <Text style={styles.empty}>No pieces in this category yet.</Text>
                ) : (
                  <ProductGrid products={list} showAdd />
                )}
              </ScrollView>
            </>
          )}
        </View>
      </View>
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
  body: { flex: 1, flexDirection: "row" },
  sidebar: {
    width: 86,
    backgroundColor: colors.surface,
    paddingTop: 8,
  },
  sideItem: {
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  sideItemActive: {
    backgroundColor: colors.white,
  },
  sideIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: colors.white,
  },
  sideIconActive: {
    borderColor: colors.accent,
  },
  sideImage: { width: "100%", height: "100%" },
  sideLabel: {
    marginTop: 6,
    fontSize: 10,
    fontWeight: "600",
    color: colors.textMuted,
    textAlign: "center",
  },
  sideLabelActive: { color: colors.accent, fontWeight: "800" },
  main: { flex: 1, backgroundColor: colors.white },
  circleScroller: { flexGrow: 0, flexShrink: 0, height: 86 },
  circles: { paddingHorizontal: 10, paddingBottom: 8, gap: 12 },
  circleItem: { width: 64, alignItems: "center" },
  circle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: colors.surface,
  },
  circleActive: { borderColor: colors.accent },
  circleImage: { width: "100%", height: "100%" },
  circleLabel: {
    marginTop: 4,
    fontSize: 10,
    color: colors.textMuted,
    textAlign: "center",
  },
  circleLabelActive: { color: colors.accent, fontWeight: "700" },
  gridWrap: { paddingBottom: 84 },
  empty: { textAlign: "center", color: colors.textMuted, marginTop: 40 },
  errorBox: {
    margin: 16,
    padding: 20,
    backgroundColor: colors.surface,
    gap: 8,
  },
  errorTitle: { fontWeight: "800", color: colors.text, fontSize: 16 },
  errorBody: { color: colors.textMuted, lineHeight: 20 },
  retry: {
    marginTop: 8,
    color: colors.accent,
    fontWeight: "800",
  },
});
