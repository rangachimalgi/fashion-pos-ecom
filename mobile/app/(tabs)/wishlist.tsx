import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AddressSheet } from "@/components/AddressSheet";
import { PageHeader } from "@/components/PageHeader";
import { PromoStrip } from "@/components/PromoStrip";
import { WishlistCard } from "@/components/WishlistCard";
import { productTypeLabel } from "@/constants/categories";
import { colors, radius } from "@/constants/theme";
import { useCatalog } from "@/context/CatalogContext";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import { isOutOfStock } from "@/lib/stock";
import { formatDeliveryLine, useAddressStore } from "@/store/useAddressStore";
import { useWishlistStore } from "@/store/useWishlistStore";

export default function WishlistScreen() {
  const items = useWishlistStore((state) => state.items);
  const { products } = useCatalog();
  const details = useAddressStore((state) => state.details);
  const [addressOpen, setAddressOpen] = useState(false);
  const [tab, setTab] = useState<"collections" | "oos">("collections");
  const [chip, setChip] = useState("all");

  const catalogById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  );

  const chips = useMemo(() => {
    const labels = new Map<string, { id: string; label: string; image: string | null }>();
    for (const item of items) {
      const label = productTypeLabel(item) ?? item.category ?? "Styles";
      if (!labels.has(label)) {
        labels.set(label, {
          id: label,
          label,
          image: getProductPrimaryImage(item),
        });
      }
    }
    return [{ id: "all", label: "All", image: items[0] ? getProductPrimaryImage(items[0]) : null }, ...labels.values()];
  }, [items]);

  const visible = useMemo(() => {
    return items.filter((item) => {
      const live = catalogById.get(item.id);
      const oos = live ? isOutOfStock(live) : false;
      if (tab === "oos" && !oos) return false;
      if (chip === "all") return true;
      const label = productTypeLabel(item) ?? item.category ?? "Styles";
      return label === chip;
    });
  }, [items, catalogById, tab, chip]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <PageHeader
        title="Wishlist"
        subtitle={`${items.length} ${items.length === 1 ? "item" : "items"}`}
        showBack
      />
      <Pressable style={styles.address} onPress={() => setAddressOpen(true)}>
        <Text style={styles.addressText} numberOfLines={1}>
          {formatDeliveryLine(details)}
        </Text>
        <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
      </Pressable>

      <View style={styles.tabs}>
        <Pressable
          style={[styles.tab, tab === "collections" && styles.tabActive]}
          onPress={() => setTab("collections")}
        >
          <Ionicons
            name="albums-outline"
            size={16}
            color={tab === "collections" ? colors.text : colors.textMuted}
          />
          <Text style={[styles.tabText, tab === "collections" && styles.tabTextActive]}>
            Collections
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tab, tab === "oos" && styles.tabActive]}
          onPress={() => setTab("oos")}
        >
          <Ionicons
            name="cube-outline"
            size={16}
            color={tab === "oos" ? colors.text : colors.textMuted}
          />
          <Text style={[styles.tabText, tab === "oos" && styles.tabTextActive]}>
            Out of stock
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {items.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.circles}
          >
            {chips.map((item) => {
              const active = chip === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setChip(item.id)}
                  style={styles.circleItem}
                >
                  <View style={[styles.circle, active && styles.circleActive]}>
                    {item.image ? (
                      <Image
                        source={resolveImageSource(item.image)}
                        style={styles.circleImage}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={styles.circleFallback} />
                    )}
                  </View>
                  <Text style={styles.circleLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <PromoStrip
          title="Ready when you are"
          subtitle="Move a saved piece to your bag anytime"
          action="Shop"
          href="/shop"
        />

        {items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Your wishlist is empty.</Text>
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {tab === "oos"
                ? "None of your saved pieces are out of stock."
                : "No saved pieces in this collection."}
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {visible.map((item) => (
              <View key={item.id} style={styles.cell}>
                <WishlistCard product={item} catalogProduct={catalogById.get(item.id)} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <AddressSheet open={addressOpen} onClose={() => setAddressOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  address: {
    marginHorizontal: 12,
    marginTop: 10,
    minHeight: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  addressText: { flex: 1, fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  tabs: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  tab: {
    flex: 1,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tabActive: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tabText: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  tabTextActive: { color: colors.text },
  content: { paddingBottom: 32 },
  circles: { paddingHorizontal: 12, paddingTop: 14, gap: 14 },
  circleItem: { width: 68, alignItems: "center" },
  circle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: "transparent",
  },
  circleActive: { borderColor: colors.accent },
  circleImage: { width: "100%", height: "100%" },
  circleFallback: { flex: 1, backgroundColor: colors.border },
  circleLabel: {
    marginTop: 6,
    fontSize: 11,
    color: colors.text,
    textAlign: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  cell: { width: "48.5%", marginBottom: 18 },
  empty: {
    marginHorizontal: 12,
    marginTop: 8,
    padding: 28,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  emptyText: { textAlign: "center", color: colors.textMuted, fontWeight: "600" },
});
