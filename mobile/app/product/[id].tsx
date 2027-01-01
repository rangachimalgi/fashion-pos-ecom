import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { StoreHeader } from "@/components/StoreHeader";
import { colors, radius } from "@/constants/theme";
import { fetchProduct } from "@/lib/catalog";
import { formatPrice } from "@/lib/money";
import { useMeasuredWidth } from "@/lib/layout";
import { getProductImages, resolveImageSource } from "@/lib/productImages";
import { useCartStore } from "@/store/useCartStore";
import { useWishlistStore } from "@/store/useWishlistStore";
import type { CompleteProduct, ProductVariant } from "@/types/product";

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const addItemToCart = useCartStore((state) => state.addItemToCart);
  const toggleWishlist = useWishlistStore((state) => state.toggle);
  const wishlisted = useWishlistStore((state) =>
    state.items.some((item) => item.id === id)
  );
  const { width, onLayout } = useMeasuredWidth();

  const [product, setProduct] = useState<CompleteProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    fetchProduct(id)
      .then((next) => {
        if (cancelled || !next) {
          if (!cancelled) setProduct(null);
          return;
        }
        setProduct(next);
        const firstInStock = next.variants.find((variant) => variant.stock_quantity > 0);
        const initial = firstInStock ?? next.variants[0] ?? null;
        setSelectedColor(initial?.color ?? null);
        setSelectedVariant(firstInStock ?? null);
      })
      .catch(() => {
        if (!cancelled) setProduct(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const colorsForProduct = useMemo(
    () =>
      product
        ? [...new Set(product.variants.map((variant) => variant.color.trim()).filter(Boolean))]
        : [],
    [product]
  );

  const sizesForColor = useMemo(() => {
    if (!product) return [];
    if (!selectedColor) return product.variants;
    return product.variants.filter(
      (variant) => variant.color.trim().toLowerCase() === selectedColor.trim().toLowerCase()
    );
  }, [product, selectedColor]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <StoreHeader showBack title="Product" />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (!product) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <StoreHeader showBack title="Product" />
        <View style={styles.center}>
          <Text style={styles.missing}>This piece is no longer in the shop.</Text>
          <Pressable onPress={() => router.back()}>
            <Text style={styles.link}>Go back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const images = getProductImages(product);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} onLayout={onLayout}>
      <StoreHeader showBack title={product.name} />
      <ScrollView contentContainerStyle={styles.content}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {(images.length ? images : [null]).map((image, index) => (
            <Image
              key={`${image ?? "empty"}-${index}`}
              source={resolveImageSource(image)}
              style={[styles.hero, { width }]}
              contentFit="cover"
            />
          ))}
        </ScrollView>

        <View style={styles.body}>
          <Text style={styles.brand}>{product.brand}</Text>
          <Text style={styles.name}>{product.name}</Text>
          <Text style={styles.price}>{formatPrice(product.base_price)}</Text>
          <Text style={styles.tax}>Inclusive of all taxes</Text>

          {colorsForProduct.length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.label}>Color</Text>
              <View style={styles.chips}>
                {colorsForProduct.map((color) => {
                  const hasStock = product.variants.some(
                    (variant) =>
                      variant.color.trim().toLowerCase() === color.trim().toLowerCase() &&
                      variant.stock_quantity > 0
                  );
                  const selected =
                    selectedColor?.trim().toLowerCase() === color.trim().toLowerCase();
                  return (
                    <Pressable
                      key={color}
                      disabled={!hasStock}
                      onPress={() => {
                        setSelectedColor(color);
                        const inColor = product.variants.filter(
                          (variant) =>
                            variant.color.trim().toLowerCase() === color.trim().toLowerCase()
                        );
                        setSelectedVariant(
                          inColor.find((variant) => variant.stock_quantity > 0) ?? null
                        );
                      }}
                      style={[
                        styles.chip,
                        selected && styles.chipSelected,
                        !hasStock && styles.chipDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                          !hasStock && styles.chipTextDisabled,
                        ]}
                      >
                        {color}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={styles.block}>
            <Text style={styles.label}>Size</Text>
            <View style={styles.chips}>
              {sizesForColor.map((variant) => {
                const selected = selectedVariant?.id === variant.id;
                const hasStock = variant.stock_quantity > 0;
                return (
                  <Pressable
                    key={variant.id}
                    disabled={!hasStock}
                    onPress={() => setSelectedVariant(variant)}
                    style={[
                      styles.chip,
                      selected && styles.chipSelected,
                      !hasStock && styles.chipDisabled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                        !hasStock && styles.chipTextDisabled,
                      ]}
                    >
                      {variant.size}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.actions}>
            <Pressable
              style={[styles.primary, !selectedVariant && styles.disabled]}
              disabled={!selectedVariant}
              onPress={() => {
                if (!selectedVariant) return;
                addItemToCart(product, selectedVariant);
                setAdded(true);
              }}
            >
              <Ionicons name="bag-outline" size={16} color={colors.white} />
              <Text style={styles.primaryText}>{added ? "Added to bag" : "Add to bag"}</Text>
            </Pressable>
            <Pressable
              style={[styles.secondary, wishlisted && styles.secondaryActive]}
              onPress={() => toggleWishlist(product)}
            >
              <Ionicons
                name={wishlisted ? "heart" : "heart-outline"}
                size={16}
                color={wishlisted ? colors.rose : colors.text}
              />
              <Text style={[styles.secondaryText, wishlisted && { color: colors.rose }]}>
                Wishlist
              </Text>
            </Pressable>
          </View>

          {product.description ? (
            <View style={styles.block}>
              <Text style={styles.label}>Details</Text>
              <Text style={styles.description}>{product.description}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  missing: { color: colors.rose, fontWeight: "700" },
  link: { color: colors.accent, fontWeight: "700" },
  content: { paddingBottom: 40 },
  hero: {
    height: 460,
    backgroundColor: colors.surface,
  },
  body: { padding: 16, gap: 6 },
  brand: {
    alignSelf: "flex-start",
    backgroundColor: colors.roseSoft,
    color: colors.rose,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  name: { fontSize: 24, fontWeight: "900", color: colors.text },
  price: { marginTop: 8, fontSize: 28, fontWeight: "900", color: colors.text },
  tax: { color: colors.success, fontWeight: "700", fontSize: 11 },
  block: { marginTop: 16, gap: 10 },
  label: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.textMuted,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  chipSelected: { backgroundColor: colors.text, borderColor: colors.text },
  chipDisabled: { backgroundColor: colors.surface, borderColor: colors.border },
  chipText: { fontWeight: "800", color: colors.text, fontSize: 12 },
  chipTextSelected: { color: colors.white },
  chipTextDisabled: { color: colors.textSubtle, textDecorationLine: "line-through" },
  actions: { flexDirection: "row", gap: 10, marginTop: 18 },
  primary: {
    flex: 1,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  disabled: { backgroundColor: colors.borderStrong },
  primaryText: {
    color: colors.white,
    fontWeight: "800",
    textTransform: "uppercase",
    fontSize: 12,
  },
  secondary: {
    flex: 1,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.text,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondaryActive: { borderColor: colors.rose, backgroundColor: colors.roseSoft },
  secondaryText: {
    color: colors.text,
    fontWeight: "800",
    textTransform: "uppercase",
    fontSize: 12,
  },
  description: { color: colors.textMuted, lineHeight: 20 },
});
