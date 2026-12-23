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
import { resolveImageSource } from "@/lib/productImages";

export function CategoryGrid({
  department,
  categories,
  heading,
}: {
  department: StoreDepartment;
  categories: CategoryMeta[];
  heading?: string;
}) {
  const router = useRouter();

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>{heading ?? department}</Text>
      <View style={styles.grid}>
        <Pressable
          style={styles.cell}
          onPress={() =>
            router.push(`/shop/${departmentToSlug(department)}/all`)
          }
        >
          <View style={styles.tile}>
            <Image
              source={resolveImageSource(categories[0]?.image)}
              style={styles.image}
              contentFit="cover"
            />
            <View style={styles.scrim} />
            <Text style={styles.label}>All {department}</Text>
          </View>
        </Pressable>
        {categories.map((category) => (
          <Pressable
            key={category.id}
            style={styles.cell}
            onPress={() =>
              router.push(
                `/shop/${departmentToSlug(department)}/${categoryToSlug(category.id)}`
              )
            }
          >
            <View style={styles.tile}>
              <Image
                source={resolveImageSource(category.image)}
                style={styles.image}
                contentFit="cover"
              />
              <View style={styles.scrim} />
              <Text style={styles.label}>{category.label}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: 22,
    paddingBottom: 8,
  },
  heading: {
    paddingHorizontal: 16,
    marginBottom: 12,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.text,
  },
  grid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 8,
  },
  cell: {
    width: "33.333%",
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  tile: {
    aspectRatio: 1,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(17,17,17,0.18)",
  },
  label: {
    position: "absolute",
    left: 6,
    right: 6,
    bottom: 10,
    textAlign: "center",
    color: colors.white,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
});
