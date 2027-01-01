import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import {
  categoryToSlug,
  departmentToSlug,
  type CategoryMeta,
  type StoreScope,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { resolveImageSource } from "@/lib/productImages";

export function CategoryRail({
  scope,
  categories,
}: {
  scope: StoreScope;
  categories: CategoryMeta[];
}) {
  const router = useRouter();
  const items = [
    {
      id: "all",
      label: "Explore",
      image: categories[0]?.image ?? "/categories/tshirts.jpg",
    },
    ...categories,
  ];

  const open = (id: string) => {
    const slug = id === "all" ? "all" : categoryToSlug(id);
    router.push(`/shop/${departmentToSlug(scope)}/${slug}` as never);
  };

  if (categories.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate="normal"
      contentContainerStyle={styles.row}
    >
      {items.map((item) => (
        <Pressable key={item.id} onPress={() => open(item.id)} style={styles.item}>
          <View style={styles.tile}>
            <Image
              source={resolveImageSource(item.image)}
              style={styles.image}
              contentFit="cover"
            />
          </View>
          <Text style={styles.label} numberOfLines={1}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 10,
    gap: 14,
  },
  item: {
    width: 72,
    alignItems: "center",
    gap: 6,
  },
  tile: {
    width: 68,
    height: 68,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.white,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
  },
});
