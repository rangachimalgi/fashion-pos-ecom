import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors } from "@/constants/theme";
import { productTypeLabel } from "@/constants/categories";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import { useWishlistStore } from "@/store/useWishlistStore";
import type { Product } from "@/types/product";

export function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const saved = useWishlistStore((state) =>
    state.items.some((item) => item.id === product.id)
  );
  const toggle = useWishlistStore((state) => state.toggle);
  const image = getProductPrimaryImage(product);
  const typeLabel = productTypeLabel(product);

  return (
    <Pressable
      onPress={() => router.push(`/product/${product.id}`)}
      style={styles.card}
    >
      <View style={styles.imageWrap}>
        {image ? (
          <Image
            source={resolveImageSource(image)}
            style={styles.image}
            contentFit="cover"
          />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>No photo yet</Text>
          </View>
        )}
        {typeLabel ? (
          <View style={styles.fitBadge}>
            <Text style={styles.fitBadgeText}>{typeLabel}</Text>
          </View>
        ) : null}
        <Pressable
          onPress={() => toggle(product)}
          hitSlop={8}
          style={styles.heart}
          accessibilityLabel={saved ? "Remove from wishlist" : "Add to wishlist"}
        >
          <Ionicons
            name={saved ? "heart" : "heart-outline"}
            size={18}
            color={saved ? colors.rose : colors.text}
          />
        </Pressable>
      </View>
      <Text style={styles.name} numberOfLines={2}>
        {product.name}
      </Text>
      <Text style={styles.meta} numberOfLines={1}>
        {product.brand}
        {typeLabel ? ` ${typeLabel}` : ""}
      </Text>
      <Text style={styles.price}>₹{product.base_price}</Text>
      <Text style={styles.tax}>Price incl. of all taxes</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
  },
  imageWrap: {
    aspectRatio: 3 / 4,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  placeholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  placeholderText: {
    color: colors.textSubtle,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  fitBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  fitBadgeText: {
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.text,
  },
  heart: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    lineHeight: 17,
  },
  meta: {
    marginTop: 2,
    fontSize: 12,
    color: colors.textMuted,
  },
  price: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
  },
  tax: {
    marginTop: 1,
    fontSize: 10,
    color: colors.textSubtle,
  },
});
