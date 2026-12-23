import { useMemo } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { ProductCard } from "@/components/ProductCard";
import {
  parseDepartmentSlug,
  productMatchesDepartment,
  productMatchesProductCategory,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForDepartment } from "@/lib/catalog";
import { useLayoutWidth } from "@/lib/layout";
import { useShopStore } from "@/store/useShopStore";

export default function ShopCategoryScreen() {
  const params = useLocalSearchParams<{ department: string; category: string }>();
  const department = parseDepartmentSlug(String(params.department ?? ""));
  const { products, categories, loading } = useCatalog();
  const searchQuery = useShopStore((state) => state.searchQuery);
  const width = useLayoutWidth();
  const cardWidth = (width - 44) / 2;

  const liveCategories = department
    ? categoriesForDepartment(department, categories)
    : [];
  const category = liveCategories.find((item) => {
    const slug = String(params.category ?? "").toLowerCase().replace(/[\s_-]/g, "");
    return (
      item.id.toLowerCase().replace(/[\s_-]/g, "") === slug ||
      item.label.toLowerCase().replace(/[\s_-]/g, "") === slug
    );
  });

  const list = useMemo(() => {
    if (!department || !category) return [];
    const query = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (!productMatchesDepartment(product, department)) return false;
      if (!productMatchesProductCategory(product, category.id)) return false;
      if (!query) return true;
      return (
        product.name.toLowerCase().includes(query) ||
        product.brand.toLowerCase().includes(query)
      );
    });
  }, [products, department, category, searchQuery]);

  return (
    <View style={styles.safe}>
      <Stack.Screen
        options={{
          title: category ? `${department} ${category.label}` : "Shop",
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <ActivityIndicator color={colors.brand} />
        ) : list.length === 0 ? (
          <Text style={styles.empty}>No pieces in this category yet.</Text>
        ) : (
          <View style={styles.grid}>
            {list.map((product) => (
              <View key={product.id} style={{ width: cardWidth }}>
                <ProductCard product={product} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  empty: { textAlign: "center", color: colors.textMuted, marginTop: 40 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
