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
import { colors, radius } from "@/constants/theme";
import { useLayoutWidth } from "@/lib/layout";
import { resolveImageSource } from "@/lib/productImages";

export function ExploreBanners({
  department,
  categories,
}: {
  department: StoreDepartment;
  categories: CategoryMeta[];
}) {
  const router = useRouter();
  const width = useLayoutWidth();
  const bannerWidth = width - 32;
  const [index, setIndex] = useState(0);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / bannerWidth);
    if (next !== index) setIndex(next);
  };

  if (categories.length === 0) return null;

  return (
    <View style={styles.wrap}>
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
            style={[styles.banner, { width: bannerWidth, backgroundColor: category.accentSoft }]}
          >
            <View style={styles.copy}>
              <Text style={[styles.kicker, { color: category.accent }]}>
                {department} · New drop
              </Text>
              <Text style={styles.title}>Explore {category.label}</Text>
              <Text style={styles.tagline}>{category.tagline}</Text>
            </View>
            <Image
              source={resolveImageSource(category.image)}
              style={styles.image}
              contentFit="cover"
            />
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
  wrap: {
    paddingHorizontal: 16,
    gap: 10,
  },
  banner: {
    minHeight: 220,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  copy: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 12,
    gap: 8,
  },
  kicker: {
    alignSelf: "flex-start",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  title: {
    fontSize: 28,
    fontWeight: "900",
    color: colors.text,
    textTransform: "uppercase",
  },
  tagline: {
    fontSize: 13,
    fontWeight: "500",
    color: colors.textMuted,
  },
  image: {
    width: "100%",
    height: 140,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
  },
  dotActive: {
    width: 16,
    backgroundColor: colors.brand,
  },
});
