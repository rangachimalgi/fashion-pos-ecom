import { useState } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import {
  categoryToSlug,
  departmentToSlug,
  type CategoryMeta,
  type StoreDepartment,
} from "@/constants/categories";
import { colors } from "@/constants/theme";
import { useMeasuredWidth } from "@/lib/layout";
import { resolveImageSource } from "@/lib/productImages";

export function ExploreBanners({
  department,
  categories,
}: {
  department: StoreDepartment;
  categories: CategoryMeta[];
}) {
  const router = useRouter();
  const { width, onLayout } = useMeasuredWidth();
  const [index, setIndex] = useState(0);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };

  if (categories.length === 0) return null;

  return (
    <View onLayout={onLayout}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {categories.map((category) => (
          <Pressable
            key={`${department}-${category.id}`}
            onPress={() =>
              router.push(
                `/shop/${departmentToSlug(department)}/${categoryToSlug(category.id)}`
              )
            }
            style={[styles.banner, { width }]}
          >
            <Image
              source={resolveImageSource(category.image)}
              style={styles.image}
              contentFit="cover"
            />
            <View style={styles.scrim} />
            <View style={styles.copy}>
              <Text style={styles.kicker}>Explore</Text>
              <Text style={styles.title}>{category.label}</Text>
              <Text style={styles.tagline}>
                {department} · {category.tagline || "New drop"}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {categories.map((category, dotIndex) => (
          <View
            key={category.id}
            style={[styles.dot, dotIndex === index && styles.dotActive]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    height: 320,
    backgroundColor: colors.surface,
  },
  image: {
    ...StyleSheet.absoluteFill,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(17,17,17,0.28)",
  },
  copy: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 28,
  },
  kicker: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  title: {
    marginTop: 4,
    color: colors.white,
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  tagline: {
    marginTop: 8,
    color: colors.white,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
  },
  dotActive: {
    backgroundColor: colors.text,
  },
});
