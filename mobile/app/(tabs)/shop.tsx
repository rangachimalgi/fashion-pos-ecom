import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryGrid } from "@/components/CategoryGrid";
import { DepartmentPills } from "@/components/DepartmentPills";
import { StoreHeader } from "@/components/StoreHeader";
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
        <View style={styles.intro}>
          <Text style={styles.title}>Shop {department}</Text>
          <Text style={styles.sub}>Pick a category to see the current drop.</Text>
        </View>
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Could not load the shop</Text>
            <Text style={styles.errorBody}>{error}</Text>
            <Text style={styles.retry} onPress={refresh}>
              Try again
            </Text>
          </View>
        ) : (
          <CategoryGrid department={department} categories={liveCategories} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 28 },
  intro: { paddingHorizontal: 16, paddingTop: 4 },
  title: {
    fontSize: 22,
    fontWeight: "900",
    color: colors.text,
  },
  sub: {
    marginTop: 4,
    color: colors.textMuted,
    fontSize: 13,
  },
  errorBox: {
    margin: 16,
    padding: 20,
    borderRadius: 16,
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
