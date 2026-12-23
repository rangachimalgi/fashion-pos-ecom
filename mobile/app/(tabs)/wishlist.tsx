import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ProductGrid } from "@/components/ProductGrid";
import { StoreHeader } from "@/components/StoreHeader";
import { colors } from "@/constants/theme";
import { useWishlistStore } from "@/store/useWishlistStore";

export default function WishlistScreen() {
  const items = useWishlistStore((state) => state.items);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StoreHeader />
      <View style={styles.header}>
        <Text style={styles.title}>Wishlist</Text>
        <Text style={styles.sub}>
          {items.length === 0 ? "Save pieces you want to come back to." : `${items.length} saved`}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Your wishlist is empty.</Text>
          </View>
        ) : (
          <ProductGrid products={items} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 12 },
  title: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: colors.text,
  },
  sub: { marginTop: 4, color: colors.textMuted, fontSize: 13 },
  content: { paddingBottom: 32 },
  empty: {
    marginHorizontal: 12,
    padding: 28,
    backgroundColor: colors.surface,
  },
  emptyText: { textAlign: "center", color: colors.textMuted, fontWeight: "600" },
});
