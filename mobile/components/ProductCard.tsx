import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, radius } from "@/constants/theme";
import { formatPrice } from "@/lib/money";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import { useWishlistStore } from "@/store/useWishlistStore";
import type { Product } from "@/types/product";

export function ProductCard({
  product,
  showAdd = false,
}: {
  product: Product;
  showAdd?: boolean;
}) {
  const router = useRouter();
  const saved = useWishlistStore((state) =>
    state.items.some((item) => item.id === product.id)
  );
  const toggle = useWishlistStore((state) => state.toggle);
  const image = getProductPrimaryImage(product);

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
            color={saved ? colors.accent : colors.textMuted}
          />
        </Pressable>
        {showAdd ? (
          <Pressable
            onPress={() => router.push(`/product/${product.id}`)}
            hitSlop={8}
            style={styles.add}
            accessibilityLabel="View sizes and add to bag"
          >
            <Ionicons name="add" size={18} color={colors.accent} />
          </Pressable>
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
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
  },
  imageWrap: {
    aspectRatio: 3 / 4,
    overflow: "hidden",
    borderRadius: radius.md,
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
  heart: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  add: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
  },
  name: {
    marginTop: 2,
    fontSize: 12,
    color: colors.textMuted,
  },
  price: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
  },
});
