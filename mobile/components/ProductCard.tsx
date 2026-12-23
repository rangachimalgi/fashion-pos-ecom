import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, radius } from "@/constants/theme";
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
        <Pressable
          onPress={() => toggle(product)}
          hitSlop={8}
          style={styles.heart}
          accessibilityLabel={saved ? "Remove from wishlist" : "Add to wishlist"}
        >
          <Ionicons
            name={saved ? "heart" : "heart-outline"}
            size={16}
            color={saved ? colors.rose : colors.text}
          />
        </Pressable>
      </View>
      <Text style={styles.brand} numberOfLines={1}>
        {product.brand}
      </Text>
      <Text style={styles.name} numberOfLines={1}>
        {product.name}
      </Text>
      {typeLabel ? <Text style={styles.type}>{typeLabel}</Text> : null}
      <Text style={styles.price}>₹{product.base_price}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    gap: 4,
  },
  imageWrap: {
    aspectRatio: 3 / 4,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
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
  heart: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
  },
  name: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.textMuted,
  },
  type: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.textSubtle,
  },
  price: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
  },
});
