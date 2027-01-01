import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, radius } from "@/constants/theme";
import { formatPrice } from "@/lib/money";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import { firstInStockVariant, isOutOfStock } from "@/lib/stock";
import { useCartStore } from "@/store/useCartStore";
import { useWishlistStore } from "@/store/useWishlistStore";
import type { CompleteProduct, Product } from "@/types/product";

export function WishlistCard({
  product,
  catalogProduct,
}: {
  product: Product;
  catalogProduct?: CompleteProduct;
}) {
  const router = useRouter();
  const remove = useWishlistStore((state) => state.remove);
  const addItemToCart = useCartStore((state) => state.addItemToCart);
  const image = getProductPrimaryImage(product);
  const live = catalogProduct ?? null;
  const outOfStock = live ? isOutOfStock(live) : false;

  const addToBag = () => {
    if (!live) {
      router.push(`/product/${product.id}`);
      return;
    }
    const variant = firstInStockVariant(live);
    if (!variant) {
      router.push(`/product/${product.id}`);
      return;
    }
    addItemToCart(live, variant);
  };

  const share = async () => {
    try {
      await Share.share({
        message: `${product.brand} ${product.name} · ${formatPrice(product.base_price)}`,
      });
    } catch {
      // Sharing can be cancelled by the user.
    }
  };

  return (
    <View style={styles.card}>
      <Pressable onPress={() => router.push(`/product/${product.id}`)}>
        <View style={styles.imageWrap}>
          <Image
            source={resolveImageSource(image)}
            style={[styles.image, outOfStock && styles.imageMuted]}
            contentFit="cover"
          />
          {outOfStock ? (
            <View style={styles.oos}>
              <Text style={styles.oosText}>OUT OF STOCK</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.brand} numberOfLines={1}>
          {product.brand}
        </Text>
        <Text style={styles.name} numberOfLines={1}>
          {product.name}
        </Text>
        <Text style={styles.price}>{formatPrice(product.base_price)}</Text>
      </Pressable>

      <View style={styles.ctaRow}>
        {outOfStock ? (
          <Pressable
            style={styles.similar}
            onPress={() => router.push("/shop")}
          >
            <Ionicons name="shirt-outline" size={14} color={colors.accent} />
            <Text style={styles.similarText}>Similar</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.add} onPress={addToBag}>
            <Ionicons name="bag-outline" size={14} color={colors.accent} />
            <Text style={styles.addText}>Add</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.actions}>
        <Pressable
          style={styles.action}
          onPress={() => remove(product.id)}
          accessibilityLabel="Remove from wishlist"
        >
          <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
        </Pressable>
        <Pressable
          style={styles.action}
          onPress={addToBag}
          accessibilityLabel="Move to bag"
        >
          <Ionicons name="bag-add-outline" size={16} color={colors.textMuted} />
        </Pressable>
        <Pressable style={styles.action} onPress={share} accessibilityLabel="Share">
          <Ionicons name="share-social-outline" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: "100%" },
  imageWrap: {
    aspectRatio: 3 / 4,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  image: { width: "100%", height: "100%" },
  imageMuted: { opacity: 0.55 },
  oos: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 28,
    backgroundColor: "rgba(80,80,80,0.72)",
    paddingVertical: 6,
  },
  oosText: {
    textAlign: "center",
    color: colors.white,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  brand: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
  },
  name: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  price: { marginTop: 4, fontSize: 14, fontWeight: "800", color: colors.text },
  ctaRow: { marginTop: 8, alignItems: "flex-end" },
  similar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.white,
  },
  similarText: { color: colors.accent, fontWeight: "700", fontSize: 12 },
  add: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.white,
  },
  addText: { color: colors.accent, fontWeight: "700", fontSize: 12 },
  actions: {
    marginTop: 8,
    flexDirection: "row",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  action: {
    flex: 1,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
    backgroundColor: colors.white,
  },
});
