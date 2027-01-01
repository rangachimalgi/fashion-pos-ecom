import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { colors, radius } from "@/constants/theme";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import { useShopStore } from "@/store/useShopStore";
import type { CompleteProduct } from "@/types/product";

export function BrandRail({ products }: { products: CompleteProduct[] }) {
  const router = useRouter();
  const setSearchQuery = useShopStore((state) => state.setSearchQuery);

  const brands = Array.from(
    products.reduce((map, product) => {
      const brand = product.brand?.trim();
      if (!brand || map.has(brand)) return map;
      map.set(brand, product);
      return map;
    }, new Map<string, CompleteProduct>())
  ).slice(0, 8);

  if (brands.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Featured Brands</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="normal"
        snapToInterval={158}
        snapToAlignment="start"
        contentContainerStyle={styles.row}
      >
        {brands.map(([brand, product]) => (
          <Pressable
            key={brand}
            style={styles.card}
            onPress={() => {
              setSearchQuery(brand);
              router.push("/");
            }}
          >
            <Image
              source={resolveImageSource(getProductPrimaryImage(product))}
              style={styles.image}
              contentFit="cover"
            />
            <Text style={styles.label} numberOfLines={1}>
              {brand}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 8, paddingBottom: 8 },
  heading: {
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 12,
  },
  row: { paddingHorizontal: 12, gap: 10 },
  card: {
    width: 148,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.white,
  },
  image: { width: "100%", height: 110, backgroundColor: colors.surface },
  label: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
});
