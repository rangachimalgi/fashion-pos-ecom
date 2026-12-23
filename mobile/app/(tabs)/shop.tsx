import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryGrid } from "@/components/CategoryGrid";
import { DepartmentPills } from "@/components/DepartmentPills";
import { StoreHeader } from "@/components/StoreHeader";
import { STORE_DEPARTMENTS } from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { categoriesForDepartment } from "@/lib/catalog";
import { useShopStore } from "@/store/useShopStore";

export default function ShopScreen() {
  const { categories, error, refresh } = useCatalog();
  const department = useShopStore((state) => state.department);
  const liveCategories = useMemo(
    () => categoriesForDepartment(department, categories),
    [department, categories]
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StoreHeader />
      <ScrollView contentContainerStyle={styles.content}>
        <DepartmentPills />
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
            <CategoryGrid
              department={department}
              categories={liveCategories}
              heading={department}
            />
            {STORE_DEPARTMENTS.filter((item) => item !== department).map((item) => (
              <CategoryGrid
                key={item}
                department={item}
                categories={categoriesForDepartment(item, categories)}
                heading={item}
              />
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 28 },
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
    color: colors.brand,
    fontWeight: "800",
  },
});
