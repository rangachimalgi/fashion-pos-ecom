import { useEffect, useMemo, useRef, useState } from "react";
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
  productMatchesDepartment,
  type CategoryMeta,
  type StoreScope,
} from "@/constants/categories";
import { colors, radius } from "@/constants/theme";
import { useMeasuredWidth } from "@/lib/layout";
import { getProductPrimaryImage, resolveImageSource } from "@/lib/productImages";
import type { CompleteProduct } from "@/types/product";

type Slide = {
  id: string;
  image: string | null;
  kicker: string;
  title: string;
  subtitle: string;
  cta: string;
  href: string;
};

const SIDE_PAD = 16;
const GAP = 12;
const AUTO_MS = 4200;

export function HeroCarousel({
  scope,
  categories,
  products,
}: {
  scope: StoreScope;
  categories: CategoryMeta[];
  products: CompleteProduct[];
}) {
  const router = useRouter();
  const { width, onLayout } = useMeasuredWidth();
  const [index, setIndex] = useState(0);
  const listRef = useRef<any>(null);
  const indexRef = useRef(0);
  const pausedRef = useRef(false);
  const slideWidth = Math.max(width - SIDE_PAD * 2 - 28, 260);
  const interval = slideWidth + GAP;

  const slides = useMemo<Slide[]>(() => {
    const scoped = products.filter((product) => productMatchesDepartment(product, scope));
    const fromProducts = scoped.slice(0, 5).map((product, slideIndex) => ({
      id: product.id,
      image: getProductPrimaryImage(product),
      kicker: slideIndex === 0 ? "Exclusive Offers" : "New this week",
      title: product.brand || "House of Eshwari",
      subtitle: product.name,
      cta: product.brand || "Shop now",
      href: `/product/${product.id}`,
    }));

    if (fromProducts.length > 0) return fromProducts;

    return categories.slice(0, 5).map((category) => ({
      id: category.id,
      image: category.image,
      kicker: "Explore",
      title: category.label,
      subtitle: category.tagline || "Fresh styles in store",
      cta: "Shop now",
      href: `/shop/${departmentToSlug(scope)}/${categoryToSlug(category.id)}`,
    }));
  }, [products, categories, scope]);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    setIndex(0);
    indexRef.current = 0;
    listRef.current?.scrollTo({ x: 0, animated: false });
  }, [scope]);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => {
      if (pausedRef.current) return;
      const next = (indexRef.current + 1) % slides.length;
      listRef.current?.scrollTo({ x: next * interval, animated: true });
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [slides.length, interval]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / interval);
    if (next !== indexRef.current && next >= 0 && next < slides.length) {
      setIndex(next);
    }
  };

  if (slides.length === 0) return null;

  return (
    <View onLayout={onLayout} style={styles.wrap}>
      <ScrollView
        ref={listRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="normal"
        snapToInterval={interval}
        snapToAlignment="start"
        disableIntervalMomentum
        bounces
        contentContainerStyle={{ paddingHorizontal: SIDE_PAD }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          pausedRef.current = true;
        }}
        onMomentumScrollEnd={() => {
          pausedRef.current = false;
        }}
      >
        {slides.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => router.push(item.href as never)}
            style={[styles.banner, { width: slideWidth, marginRight: GAP }]}
          >
            <Image
              source={resolveImageSource(item.image)}
              style={styles.image}
              contentFit="cover"
            />
            <View style={styles.scrim} />
            <View style={styles.copy}>
              <Text style={styles.kicker}>{item.kicker}</Text>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {item.subtitle}
              </Text>
              <View style={styles.cta}>
                <Text style={styles.ctaText}>{item.cta}</Text>
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {slides.map((slide, dotIndex) => (
          <View
            key={slide.id}
            style={[styles.dot, dotIndex === index && styles.dotActive]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: 4,
  },
  banner: {
    height: 268,
    borderRadius: radius.lg,
    overflow: "hidden",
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
    left: 18,
    right: 18,
    bottom: 22,
    alignItems: "center",
  },
  kicker: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
  },
  title: {
    marginTop: 4,
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    marginTop: 4,
    color: "rgba(255,255,255,0.9)",
    fontSize: 13,
    textAlign: "center",
  },
  cta: {
    marginTop: 14,
    minWidth: 140,
    paddingHorizontal: 22,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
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
    backgroundColor: "#C5CED8",
  },
  dotActive: {
    backgroundColor: colors.text,
    width: 16,
    height: 6,
    borderRadius: 3,
  },
});
