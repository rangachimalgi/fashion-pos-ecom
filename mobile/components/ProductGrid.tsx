import { StyleSheet, View } from "react-native";
import { ProductCard } from "@/components/ProductCard";
import type { Product } from "@/types/product";

export function ProductGrid({
  products,
  showAdd = false,
}: {
  products: Product[];
  showAdd?: boolean;
}) {
  return (
    <View style={styles.grid}>
      {products.map((product) => (
        <View key={product.id} style={styles.cell}>
          <ProductCard product={product} showAdd={showAdd} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  cell: {
    width: "48.5%",
    marginBottom: 18,
  },
});
