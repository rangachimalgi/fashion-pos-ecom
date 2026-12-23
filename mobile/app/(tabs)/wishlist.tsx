import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ProductCard } from "@/components/ProductCard";
import { colors } from "@/constants/theme";
import { useLayoutWidth } from "@/lib/layout";
import { useWishlistStore } from "@/store/useWishlistStore";

export default function WishlistScreen() {
  const items = useWishlistStore((state) => state.items);
  const width = useLayoutWidth();
  const cardWidth = (width - 44) / 2;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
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
          <View style={styles.grid}>
            {items.map((product) => (
              <View key={product.id} style={{ width: cardWidth }}>
                <ProductCard product={product} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 24, fontWeight: "900", color: colors.text },
  sub: { marginTop: 4, color: colors.textMuted },
  content: { padding: 16, paddingBottom: 32 },
  empty: {
    padding: 28,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  emptyText: { textAlign: "center", color: colors.textMuted, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
