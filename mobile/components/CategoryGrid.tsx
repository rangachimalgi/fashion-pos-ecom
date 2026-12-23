import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import {
  categoryToSlug,
  departmentToSlug,
  type CategoryMeta,
  type StoreDepartment,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useLayoutWidth } from "@/lib/layout";
import { resolveImageSource } from "@/lib/productImages";

export function CategoryGrid({
  department,
  categories,
}: {
  department: StoreDepartment;
  categories: CategoryMeta[];
}) {
  const router = useRouter();
  const width = useLayoutWidth();
  const cardWidth = (width - 44) / 2;

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Shop by category</Text>
      <Text style={styles.sub}>{department} picks — tap what you came for.</Text>
      <View style={styles.grid}>
        {categories.map((category) => (
          <Pressable
            key={category.id}
            style={{ width: cardWidth }}
            onPress={() =>
              router.push(
                `/shop/${departmentToSlug(department)}/${categoryToSlug(category.id)}`
              )
            }
          >
            <Image
              source={resolveImageSource(category.image)}
              style={styles.image}
              contentFit="cover"
            />
            <Text style={styles.label}>{category.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 12,
  },
  heading: {
    textAlign: "center",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: colors.text,
  },
  sub: {
    marginTop: 4,
    marginBottom: 18,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "500",
    color: colors.textSubtle,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  image: {
    width: "100%",
    aspectRatio: 3 / 4,
    backgroundColor: colors.surface,
  },
  label: {
    marginTop: 10,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.text,
  },
});
